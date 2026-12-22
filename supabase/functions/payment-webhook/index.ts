// =====================================================================
// PUSHUP LEGENDS — Production-Ready Supabase Payment Webhook Edge Function
// Supports native protocols for:
//   - Payme  (JSON-RPC 2.0 Merchant API, Basic Auth)
//   - Click  (Prepare/Complete, MD5 signature check)
//   - Uzum   (HMAC-SHA256 webhook verification)
//   - Stripe (HMAC-SHA256 + timestamp replay check + key rotation)
//
// SECURITY GUARANTEES:
// - Zero secrets stored in frontend or hardcoded here.
// - Configure secrets strictly in Supabase Edge Function Secrets:
//     SUPABASE_URL
//     SUPABASE_SERVICE_ROLE_KEY
//     PAYME_SECRET_KEY        (optional until Payme is live)
//     PAYME_LOGIN             (defaults to 'Paycom')
//     CLICK_SECRET_KEY        (optional until Click is live)
//     CLICK_SERVICE_ID        (optional extra guard)
//     UZUM_WEBHOOK_SECRET     (optional until Uzum Pay is live)
//     STRIPE_WEBHOOK_SECRET   (optional until Stripe is live)
// - Clients can NEVER settle, fail, or refund orders directly.
// - All financial transitions go through atomic service_role RPCs:
//     settle_payment_order, fail_payment_order, refund_payment_order.
//
// DEPLOY LATER (when merchant keys are ready):
//   supabase functions deploy payment-webhook --no-verify-jwt
// =====================================================================

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  CLICK_ERRORS,
  PAYME_ERRORS,
  extractPaymeOrderId,
  isSupportedProvider,
  isValidUuid,
  mapPaymeState,
  normalizeStripeEvent,
  normalizeUzumEvent,
  parseClickParams,
  parseUzsSomToTiyin,
  verifyClickSignature,
  verifyPaymeAuthHeader,
  verifyStripeSignature,
  verifyUzumSignature,
  type SupportedProvider
} from './providers.ts';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}

function paymeOk(id: unknown, result: unknown): Response {
  return json({ jsonrpc: '2.0', id: id ?? null, result }, 200);
}

function paymeErr(
  id: unknown,
  err: { code: number; message: { uz: string; ru: string; en: string } },
  data?: string
): Response {
  return json(
    {
      jsonrpc: '2.0',
      id: id ?? null,
      error: data ? { code: err.code, message: err.message, data } : { code: err.code, message: err.message }
    },
    200
  );
}

function getAdminClient(): SupabaseClient | null {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

interface OrderRow {
  id: string;
  provider: string;
  provider_order_id: string | null;
  currency: string;
  amount_minor: number;
  status: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  paid_at: string | null;
  refunded_at: string | null;
}

async function fetchOrderById(admin: SupabaseClient, orderId: string): Promise<OrderRow | null> {
  if (!isValidUuid(orderId)) return null;
  const { data } = await admin
    .from('payment_orders')
    .select('id, provider, provider_order_id, currency, amount_minor, status, metadata, created_at, paid_at, refunded_at')
    .eq('id', orderId)
    .maybeSingle();
  return (data as OrderRow | null) ?? null;
}

async function fetchOrderByProviderTxn(
  admin: SupabaseClient,
  provider: SupportedProvider,
  providerTxnId: string
): Promise<OrderRow | null> {
  if (!providerTxnId) return null;
  const { data } = await admin
    .from('payment_orders')
    .select('id, provider, provider_order_id, currency, amount_minor, status, metadata, created_at, paid_at, refunded_at')
    .eq('provider', provider)
    .eq('provider_order_id', providerTxnId)
    .maybeSingle();
  return (data as OrderRow | null) ?? null;
}

async function logWebhookEvent(
  admin: SupabaseClient,
  entry: {
    provider: SupportedProvider;
    eventId: string;
    eventType: string;
    orderId: string | null;
    signatureValid: boolean;
    payload: Record<string, unknown>;
  }
): Promise<{ duplicate: boolean; error?: string }> {
  const { error } = await admin.from('payment_webhook_events').insert({
    provider: entry.provider,
    event_id: entry.eventId,
    event_type: entry.eventType,
    order_id: entry.orderId && isValidUuid(entry.orderId) ? entry.orderId : null,
    signature_valid: entry.signatureValid,
    payload: entry.payload
  });

  if (!error) return { duplicate: false };
  // Postgres unique violation -> safe replay ack
  if (error.code === '23505') return { duplicate: true };
  return { duplicate: false, error: error.message };
}

async function markWebhookProcessed(
  admin: SupabaseClient,
  provider: SupportedProvider,
  eventId: string,
  errorMessage?: string
) {
  await admin
    .from('payment_webhook_events')
    .update(
      errorMessage
        ? { error_message: errorMessage.slice(0, 500) }
        : { processed: true, processed_at: new Date().toISOString() }
    )
    .eq('provider', provider)
    .eq('event_id', eventId);
}

// =====================================================================
// PAYME MERCHANT API (JSON-RPC 2.0)
// =====================================================================
async function handlePayme(req: Request, rawBody: string, admin: SupabaseClient): Promise<Response> {
  const secretKey = Deno.env.get('PAYME_SECRET_KEY') ?? '';
  const login = Deno.env.get('PAYME_LOGIN') ?? 'Paycom';
  const authHeader = req.headers.get('authorization') ?? '';

  let rpc: { id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    rpc = JSON.parse(rawBody);
  } catch {
    return paymeErr(null, PAYME_ERRORS.INVALID_JSON);
  }

  if (!verifyPaymeAuthHeader(authHeader, secretKey, login)) {
    return paymeErr(rpc.id, PAYME_ERRORS.UNAUTHORIZED);
  }

  const method = String(rpc.method ?? '');
  const params = rpc.params ?? {};

  if (method === 'CheckPerformTransaction') {
    const orderId = extractPaymeOrderId(params);
    const amount = Number(params.amount ?? 0);
    const order = await fetchOrderById(admin, orderId);
    if (!order || order.provider !== 'payme') {
      return paymeErr(rpc.id, PAYME_ERRORS.ORDER_NOT_FOUND, 'order_id');
    }
    if (order.currency !== 'UZS' || Number(order.amount_minor) !== amount) {
      return paymeErr(rpc.id, PAYME_ERRORS.INVALID_AMOUNT, 'amount');
    }
    if (order.status !== 'pending') {
      return paymeErr(rpc.id, PAYME_ERRORS.CANNOT_PERFORM, 'status');
    }
    return paymeOk(rpc.id, { allow: true });
  }

  if (method === 'CreateTransaction') {
    const paymeTxnId = String(params.id ?? '').trim();
    const orderId = extractPaymeOrderId(params);
    const amount = Number(params.amount ?? 0);
    const createTime = Number(params.time ?? Date.now());

    if (!paymeTxnId) return paymeErr(rpc.id, PAYME_ERRORS.TXN_NOT_FOUND);
    const order = await fetchOrderById(admin, orderId);
    if (!order || order.provider !== 'payme') {
      return paymeErr(rpc.id, PAYME_ERRORS.ORDER_NOT_FOUND, 'order_id');
    }
    if (order.currency !== 'UZS' || Number(order.amount_minor) !== amount) {
      return paymeErr(rpc.id, PAYME_ERRORS.INVALID_AMOUNT, 'amount');
    }
    if (order.status !== 'pending' && order.provider_order_id !== paymeTxnId) {
      return paymeErr(rpc.id, PAYME_ERRORS.CANNOT_PERFORM);
    }

    // Bind Payme transaction id idempotently to the order (prevents concurrent double-bind)
    let boundTxnId = order.provider_order_id;
    let storedCreateTime = Number((order.metadata?.payme_create_time as number | undefined) ?? createTime);
    if (!boundTxnId) {
      const nextMeta = { ...(order.metadata ?? {}), payme_create_time: createTime };
      const { data: claimed } = await admin
        .from('payment_orders')
        .update({ provider_order_id: paymeTxnId, metadata: nextMeta, updated_at: new Date().toISOString() })
        .eq('id', order.id)
        .is('provider_order_id', null)
        .select('provider_order_id, metadata')
        .maybeSingle();
      if (claimed) {
        boundTxnId = claimed.provider_order_id;
        storedCreateTime = Number(((claimed.metadata as Record<string, unknown> | null)?.payme_create_time) ?? createTime);
      } else {
        const latest = await fetchOrderById(admin, order.id);
        boundTxnId = latest?.provider_order_id ?? null;
      }
    }
    if (boundTxnId !== paymeTxnId) {
      return paymeErr(rpc.id, PAYME_ERRORS.CANNOT_PERFORM, 'transaction_already_exists');
    }

    await logWebhookEvent(admin, {
      provider: 'payme',
      eventId: `create:${paymeTxnId}`,
      eventType: method,
      orderId: order.id,
      signatureValid: true,
      payload: params
    });
    await markWebhookProcessed(admin, 'payme', `create:${paymeTxnId}`);

    return paymeOk(rpc.id, {
      create_time: storedCreateTime,
      transaction: order.id,
      state: mapPaymeState(order.status)
    });
  }

  if (method === 'PerformTransaction') {
    const paymeTxnId = String(params.id ?? '').trim();
    const order = await fetchOrderByProviderTxn(admin, 'payme', paymeTxnId);
    if (!order) return paymeErr(rpc.id, PAYME_ERRORS.TXN_NOT_FOUND);

    const eventId = `perform:${paymeTxnId}`;
    await logWebhookEvent(admin, {
      provider: 'payme',
      eventId,
      eventType: method,
      orderId: order.id,
      signatureValid: true,
      payload: params
    });

    const { error } = await admin.rpc('settle_payment_order', {
      p_order_id: order.id,
      p_provider_txn_id: paymeTxnId,
      p_amount_minor: order.amount_minor,
      p_currency: order.currency
    });
    if (error) {
      await markWebhookProcessed(admin, 'payme', eventId, error.message);
      return paymeErr(rpc.id, PAYME_ERRORS.CANNOT_PERFORM, error.message);
    }

    await markWebhookProcessed(admin, 'payme', eventId);
    const updated = await fetchOrderById(admin, order.id);
    const performTime = updated?.paid_at ? new Date(updated.paid_at).getTime() : Date.now();
    return paymeOk(rpc.id, {
      transaction: order.id,
      perform_time: performTime,
      state: 2
    });
  }

  if (method === 'CancelTransaction') {
    const paymeTxnId = String(params.id ?? '').trim();
    const reason = String(params.reason ?? 'payme_cancelled');
    const order = await fetchOrderByProviderTxn(admin, 'payme', paymeTxnId);
    if (!order) return paymeErr(rpc.id, PAYME_ERRORS.TXN_NOT_FOUND);

    const eventId = `cancel:${paymeTxnId}`;
    await logWebhookEvent(admin, {
      provider: 'payme',
      eventId,
      eventType: method,
      orderId: order.id,
      signatureValid: true,
      payload: params
    });

    const rpcRes =
      order.status === 'paid' || order.status === 'refunded'
        ? await admin.rpc('refund_payment_order', {
            p_order_id: order.id,
            p_provider_txn_id: `${paymeTxnId}:cancel`,
            p_note: `Payme cancel reason=${reason}`
          })
        : await admin.rpc('fail_payment_order', {
            p_order_id: order.id,
            p_reason: `payme_cancel:${reason}`
          });

    if (rpcRes.error) {
      await markWebhookProcessed(admin, 'payme', eventId, rpcRes.error.message);
      return paymeErr(rpc.id, PAYME_ERRORS.CANNOT_PERFORM, rpcRes.error.message);
    }

    await markWebhookProcessed(admin, 'payme', eventId);
    return paymeOk(rpc.id, {
      transaction: order.id,
      cancel_time: Date.now(),
      state: order.status === 'paid' || order.status === 'refunded' ? -2 : -1
    });
  }

  if (method === 'CheckTransaction') {
    const paymeTxnId = String(params.id ?? '').trim();
    const order = await fetchOrderByProviderTxn(admin, 'payme', paymeTxnId);
    if (!order) return paymeErr(rpc.id, PAYME_ERRORS.TXN_NOT_FOUND);

    return paymeOk(rpc.id, {
      create_time: Number((order.metadata?.payme_create_time as number | undefined) ?? new Date(order.created_at).getTime()),
      perform_time: order.paid_at ? new Date(order.paid_at).getTime() : 0,
      cancel_time: order.refunded_at ? new Date(order.refunded_at).getTime() : 0,
      transaction: order.id,
      state: mapPaymeState(order.status),
      reason: order.status === 'refunded' ? 5 : order.status === 'failed' ? 3 : null
    });
  }

  return paymeErr(rpc.id, PAYME_ERRORS.METHOD_NOT_FOUND);
}

// =====================================================================
// CLICK MERCHANT API (Prepare action=0 / Complete action=1)
// =====================================================================
async function handleClick(req: Request, rawBody: string, admin: SupabaseClient): Promise<Response> {
  const secretKey = Deno.env.get('CLICK_SECRET_KEY') ?? '';
  const serviceId = Deno.env.get('CLICK_SERVICE_ID') || undefined;
  const contentType = req.headers.get('content-type') ?? '';

  let parsed: Record<string, unknown> = {};
  if (contentType.includes('application/x-www-form-urlencoded')) {
    parsed = Object.fromEntries(new URLSearchParams(rawBody).entries());
  } else {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return json({ error: CLICK_ERRORS.ACTION_NOT_FOUND, error_note: 'Invalid payload' }, 200);
    }
  }

  const p = parseClickParams(parsed);
  if (!verifyClickSignature(p, secretKey, serviceId)) {
    return json({ error: CLICK_ERRORS.SIGN_FAILED, error_note: 'SIGN CHECK FAILED!' }, 200);
  }

  const order = await fetchOrderById(admin, p.merchant_trans_id);
  if (!order || order.provider !== 'click') {
    return json({ error: CLICK_ERRORS.ORDER_NOT_FOUND, error_note: 'Order not found' }, 200);
  }

  const amountTiyin = parseUzsSomToTiyin(p.amount);
  if (!amountTiyin || order.currency !== 'UZS' || Number(order.amount_minor) !== amountTiyin) {
    return json({ error: CLICK_ERRORS.INVALID_AMOUNT, error_note: 'Incorrect parameter amount' }, 200);
  }

  // Prepare (action=0)
  if (p.action === '0') {
    if (order.status === 'paid') {
      return json({ error: CLICK_ERRORS.ALREADY_PAID, error_note: 'Already paid' }, 200);
    }
    if (order.status !== 'pending') {
      return json({ error: CLICK_ERRORS.TXN_CANCELLED, error_note: 'Transaction cancelled' }, 200);
    }

    const eventId = `prepare:${p.click_trans_id}`;
    await logWebhookEvent(admin, {
      provider: 'click',
      eventId,
      eventType: 'click.prepare',
      orderId: order.id,
      signatureValid: true,
      payload: parsed
    });
    await markWebhookProcessed(admin, 'click', eventId);

    return json({
      click_trans_id: p.click_trans_id,
      merchant_trans_id: order.id,
      merchant_prepare_id: order.id,
      error: CLICK_ERRORS.OK,
      error_note: 'Success'
    });
  }

  // Complete (action=1)
  if (p.action === '1') {
    const eventId = `complete:${p.click_trans_id}`;
    const log = await logWebhookEvent(admin, {
      provider: 'click',
      eventId,
      eventType: 'click.complete',
      orderId: order.id,
      signatureValid: true,
      payload: parsed
    });
    if (log.duplicate) {
      return json({
        click_trans_id: p.click_trans_id,
        merchant_trans_id: order.id,
        merchant_confirm_id: order.id,
        error: CLICK_ERRORS.OK,
        error_note: 'Already processed'
      });
    }

    const clickErr = Number(p.error || '0');
    if (clickErr < 0) {
      if (order.status === 'pending') {
        await admin.rpc('fail_payment_order', {
          p_order_id: order.id,
          p_reason: p.error_note || `click_error:${clickErr}`
        });
      }
      await markWebhookProcessed(admin, 'click', eventId);
      return json({
        click_trans_id: p.click_trans_id,
        merchant_trans_id: order.id,
        merchant_confirm_id: order.id,
        error: CLICK_ERRORS.TXN_CANCELLED,
        error_note: 'Transaction cancelled'
      });
    }

    if (p.merchant_prepare_id && p.merchant_prepare_id !== order.id) {
      await markWebhookProcessed(admin, 'click', eventId, 'prepare_id_mismatch');
      return json({ error: CLICK_ERRORS.TXN_NOT_FOUND, error_note: 'Transaction does not exist' }, 200);
    }

    const { error } = await admin.rpc('settle_payment_order', {
      p_order_id: order.id,
      p_provider_txn_id: p.click_trans_id,
      p_amount_minor: order.amount_minor,
      p_currency: order.currency
    });
    if (error) {
      await markWebhookProcessed(admin, 'click', eventId, error.message);
      return json({ error: CLICK_ERRORS.TXN_CANCELLED, error_note: error.message }, 200);
    }

    await markWebhookProcessed(admin, 'click', eventId);
    return json({
      click_trans_id: p.click_trans_id,
      merchant_trans_id: order.id,
      merchant_confirm_id: order.id,
      error: CLICK_ERRORS.OK,
      error_note: 'Success'
    });
  }

  return json({ error: CLICK_ERRORS.ACTION_NOT_FOUND, error_note: 'Action not found' }, 200);
}

// =====================================================================
// UZUM PAY & STRIPE (Signed JSON Webhooks)
// =====================================================================
async function handleSignedJsonProvider(
  provider: 'uzum' | 'stripe',
  req: Request,
  rawBody: string,
  admin: SupabaseClient
): Promise<Response> {
  const valid =
    provider === 'uzum'
      ? await verifyUzumSignature(
          Deno.env.get('UZUM_WEBHOOK_SECRET') ?? '',
          req.headers.get('x-uzum-signature') ?? '',
          rawBody
        )
      : await verifyStripeSignature(
          Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '',
          req.headers.get('stripe-signature') ?? '',
          rawBody
        );

  if (!valid) return json({ error: 'invalid_signature' }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const evt = provider === 'uzum' ? normalizeUzumEvent(payload) : normalizeStripeEvent(payload);
  if (!evt.eventId) return json({ error: 'missing_event_id' }, 400);

  if (evt.action === 'ignore') {
    return json({ ok: true, ignored: true, event_type: evt.eventType }, 200);
  }

  if (!isValidUuid(evt.orderId)) {
    return json({ error: 'invalid_or_missing_order_id' }, 400);
  }

  const log = await logWebhookEvent(admin, {
    provider,
    eventId: evt.eventId,
    eventType: evt.eventType,
    orderId: evt.orderId,
    signatureValid: true,
    payload
  });
  if (log.duplicate) return json({ ok: true, duplicate: true }, 200);
  if (log.error) return json({ error: log.error }, 500);

  try {
    let result: unknown = null;
    if (evt.action === 'succeeded') {
      const { data, error } = await admin.rpc('settle_payment_order', {
        p_order_id: evt.orderId,
        p_provider_txn_id: evt.providerTxnId,
        p_amount_minor: evt.amountMinor,
        p_currency: evt.currency
      });
      if (error) throw error;
      result = data;
    } else if (evt.action === 'failed') {
      const { data, error } = await admin.rpc('fail_payment_order', {
        p_order_id: evt.orderId,
        p_reason: evt.reason
      });
      if (error) throw error;
      result = data;
    } else if (evt.action === 'refunded') {
      const { data, error } = await admin.rpc('refund_payment_order', {
        p_order_id: evt.orderId,
        p_provider_txn_id: evt.providerTxnId,
        p_note: evt.reason
      });
      if (error) throw error;
      result = data;
    }

    await markWebhookProcessed(admin, provider, evt.eventId);
    return json({ ok: true, result }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'processing_failed';
    await markWebhookProcessed(admin, provider, evt.eventId, message);
    return json({ error: message }, 422);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const url = new URL(req.url);
  const provider = (url.searchParams.get('provider') ?? '').toLowerCase();
  if (!isSupportedProvider(provider)) {
    return json({ error: 'unsupported_provider' }, 400);
  }

  const admin = getAdminClient();
  if (!admin) {
    return json({ error: 'server_not_configured' }, 500);
  }

  const rawBody = await req.text();
  if (provider === 'payme') return handlePayme(req, rawBody, admin);
  if (provider === 'click') return handleClick(req, rawBody, admin);
  return handleSignedJsonProvider(provider, req, rawBody, admin);
});

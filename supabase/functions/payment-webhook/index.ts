// =====================================================================
// PUSHUP LEGENDS — Server-Side Payment Webhook Edge Function Scaffold
// Supports: Payme, Click, Uzum Pay, Stripe
//
// SECURITY RULES:
// - Zero secrets are stored in the frontend or hardcoded here.
// - Configure merchant keys strictly in Supabase Edge Function Secrets:
//     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//     PAYME_SECRET_KEY, CLICK_SECRET_KEY, UZUM_WEBHOOK_SECRET, STRIPE_WEBHOOK_SECRET
// - Deploy ONLY after review and approval:
//     supabase functions deploy payment-webhook --no-verify-jwt
// =====================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type SupportedProvider = 'payme' | 'click' | 'uzum' | 'stripe';

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifySignature(
  provider: SupportedProvider,
  req: Request,
  rawBody: string
): Promise<boolean> {
  if (provider === 'payme') {
    const key = Deno.env.get('PAYME_SECRET_KEY');
    const auth = req.headers.get('authorization') ?? '';
    if (!key || !auth.startsWith('Basic ')) return false;
    const expected = 'Basic ' + btoa(`Paycom:${key}`);
    return constantTimeEqual(auth, expected);
  }

  if (provider === 'click') {
    const key = Deno.env.get('CLICK_SECRET_KEY');
    const sig = req.headers.get('x-click-signature') ?? '';
    if (!key || !sig) return false;
    const expected = await hmacSha256Hex(key, rawBody);
    return constantTimeEqual(sig.toLowerCase(), expected);
  }

  if (provider === 'uzum') {
    const key = Deno.env.get('UZUM_WEBHOOK_SECRET');
    const sig = req.headers.get('x-uzum-signature') ?? '';
    if (!key || !sig) return false;
    const expected = await hmacSha256Hex(key, rawBody);
    return constantTimeEqual(sig.toLowerCase(), expected);
  }

  if (provider === 'stripe') {
    const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
    const header = req.headers.get('stripe-signature') ?? '';
    if (!secret || !header) return false;
    const parts = Object.fromEntries(
      header.split(',').map((pair) => {
        const idx = pair.indexOf('=');
        return idx > 0 ? [pair.slice(0, idx), pair.slice(idx + 1)] : [pair, ''];
      })
    );
    if (!parts.t || !parts.v1) return false;
    const signedPayload = `${parts.t}.${rawBody}`;
    const expected = await hmacSha256Hex(secret, signedPayload);
    return constantTimeEqual(parts.v1.toLowerCase(), expected);
  }

  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: { 'content-type': 'application/json' }
    });
  }

  const url = new URL(req.url);
  const provider = (url.searchParams.get('provider') ?? '').toLowerCase() as SupportedProvider;
  if (!['payme', 'click', 'uzum', 'stripe'].includes(provider)) {
    return new Response(JSON.stringify({ error: 'unsupported_provider' }), {
      status: 400,
      headers: { 'content-type': 'application/json' }
    });
  }

  const rawBody = await req.text();
  const signatureValid = await verifySignature(provider, req, rawBody);
  if (!signatureValid) {
    return new Response(JSON.stringify({ error: 'invalid_signature' }), {
      status: 401,
      headers: { 'content-type': 'application/json' }
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'server_not_configured' }), {
      status: 500,
      headers: { 'content-type': 'application/json' }
    });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'invalid_json' }), {
      status: 400,
      headers: { 'content-type': 'application/json' }
    });
  }

  // Normalized event fields (map each provider's native payload before production use)
  const eventId = String(payload.event_id ?? payload.id ?? '');
  const eventType = String(payload.event_type ?? payload.type ?? '');
  const orderId = String(payload.order_id ?? '');
  const providerTxnId = String(payload.provider_txn_id ?? eventId);
  const amountMinor = Number(payload.amount_minor ?? 0);
  const currency = String(payload.currency ?? 'UZS').toUpperCase();

  if (!eventId || !orderId) {
    return new Response(JSON.stringify({ error: 'missing_required_fields' }), {
      status: 400,
      headers: { 'content-type': 'application/json' }
    });
  }

  // Strict replay protection via unique (provider, event_id)
  const { error: logErr } = await admin.from('payment_webhook_events').insert({
    provider,
    event_id: eventId,
    event_type: eventType,
    order_id: orderId,
    signature_valid: true,
    payload
  });
  if (logErr) {
    // Duplicate delivery -> acknowledge cleanly without double processing
    return new Response(JSON.stringify({ ok: true, duplicate: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  }

  try {
    let result: unknown = null;
    if (eventType === 'payment.succeeded') {
      const { data, error } = await admin.rpc('settle_payment_order', {
        p_order_id: orderId,
        p_provider_txn_id: providerTxnId,
        p_amount_minor: amountMinor,
        p_currency: currency
      });
      if (error) throw error;
      result = data;
    } else if (eventType === 'payment.failed' || eventType === 'payment.cancelled') {
      const { data, error } = await admin.rpc('fail_payment_order', {
        p_order_id: orderId,
        p_reason: String(payload.reason ?? eventType)
      });
      if (error) throw error;
      result = data;
    } else if (eventType === 'payment.refunded') {
      const { data, error } = await admin.rpc('refund_payment_order', {
        p_order_id: orderId,
        p_provider_txn_id: providerTxnId,
        p_note: String(payload.reason ?? 'provider_refund')
      });
      if (error) throw error;
      result = data;
    }

    await admin
      .from('payment_webhook_events')
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq('provider', provider)
      .eq('event_id', eventId);

    return new Response(JSON.stringify({ ok: true, result }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'processing_failed';
    await admin
      .from('payment_webhook_events')
      .update({ error_message: message })
      .eq('provider', provider)
      .eq('event_id', eventId);

    return new Response(JSON.stringify({ error: message }), {
      status: 422,
      headers: { 'content-type': 'application/json' }
    });
  }
});

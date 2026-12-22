// =====================================================================
// PUSHUP LEGENDS — Pure Payment Webhook Signature & Adapter Helpers
// Runtime-agnostic (runs identically in Supabase Edge Deno & Node tests).
// Zero secrets are stored or logged here.
// =====================================================================

export type SupportedProvider = 'payme' | 'click' | 'uzum' | 'stripe';

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function isSupportedProvider(value: string): value is SupportedProvider {
  return value === 'payme' || value === 'click' || value === 'uzum' || value === 'stripe';
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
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

// ---------------------------------------------------------------------
// Compact RFC 1321 MD5 (required for Click Merchant API signature check)
// ---------------------------------------------------------------------
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i += 1) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

function rotl(x: number, c: number): number {
  return ((x << c) | (x >>> (32 - c))) >>> 0;
}

function toHexLE(n: number): string {
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
  }
  return out;
}

export function md5Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, bitLen >>> 0, true);
  view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i += 1) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }

      const word = view.getUint32(offset + g * 4, true);
      const next = (A + (F >>> 0) + MD5_K[i] + word) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotl(next, MD5_S[i])) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  return toHexLE(a0) + toHexLE(b0) + toHexLE(c0) + toHexLE(d0);
}

// ---------------------------------------------------------------------
// Payme Merchant API (JSON-RPC 2.0) helpers
// ---------------------------------------------------------------------
export const PAYME_ERRORS = {
  UNAUTHORIZED: { code: -32504, message: { uz: 'Avtorizatsiya xatosi', ru: 'Недостаточно привилегий', en: 'Unauthorized' } },
  INVALID_JSON: { code: -32700, message: { uz: 'Noto‘g‘ri JSON', ru: 'Ошибка разбора JSON', en: 'Parse error' } },
  METHOD_NOT_FOUND: { code: -32601, message: { uz: 'Metod topilmadi', ru: 'Метод не найден', en: 'Method not found' } },
  INVALID_AMOUNT: { code: -31001, message: { uz: 'Noto‘g‘ri summa', ru: 'Неверная сумма', en: 'Invalid amount' } },
  TXN_NOT_FOUND: { code: -31003, message: { uz: 'Tranzaksiya topilmadi', ru: 'Транзакция не найдена', en: 'Transaction not found' } },
  CANNOT_PERFORM: { code: -31008, message: { uz: 'Amalni bajarib bo‘lmaydi', ru: 'Невозможно выполнить операцию', en: 'Cannot perform operation' } },
  ORDER_NOT_FOUND: { code: -31050, message: { uz: 'Buyurtma topilmadi', ru: 'Заказ не найден', en: 'Order not found' } }
} as const;

export function verifyPaymeAuthHeader(
  authHeader: string,
  secretKey: string,
  login = 'Paycom'
): boolean {
  if (!secretKey || !authHeader.startsWith('Basic ')) return false;
  const expected = 'Basic ' + btoa(`${login}:${secretKey}`);
  return constantTimeEqual(authHeader, expected);
}

export function extractPaymeOrderId(params: Record<string, unknown> | undefined): string {
  const account = params?.account;
  if (!account || typeof account !== 'object') return '';
  const rec = account as Record<string, unknown>;
  const raw = rec.order_id ?? rec.orderId ?? rec.id ?? '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export function mapPaymeState(status: string): number {
  if (status === 'paid') return 2;
  if (status === 'pending') return 1;
  if (status === 'refunded') return -2;
  return -1;
}

// ---------------------------------------------------------------------
// Click Merchant API (Prepare action=0 / Complete action=1) helpers
// ---------------------------------------------------------------------
export const CLICK_ERRORS = {
  OK: 0,
  SIGN_FAILED: -1,
  INVALID_AMOUNT: -2,
  ACTION_NOT_FOUND: -3,
  ALREADY_PAID: -4,
  ORDER_NOT_FOUND: -5,
  TXN_NOT_FOUND: -6,
  TXN_CANCELLED: -9
} as const;

export interface ClickWebhookParams {
  click_trans_id: string;
  service_id: string;
  click_paydoc_id: string;
  merchant_trans_id: string;
  merchant_prepare_id: string;
  amount: string;
  action: string;
  error: string;
  error_note: string;
  sign_time: string;
  sign_string: string;
}

export function parseClickParams(raw: Record<string, unknown>): ClickWebhookParams {
  const str = (key: string) => String(raw[key] ?? '').trim();
  return {
    click_trans_id: str('click_trans_id'),
    service_id: str('service_id'),
    click_paydoc_id: str('click_paydoc_id'),
    merchant_trans_id: str('merchant_trans_id'),
    merchant_prepare_id: str('merchant_prepare_id'),
    amount: str('amount'),
    action: str('action'),
    error: str('error'),
    error_note: str('error_note'),
    sign_time: str('sign_time'),
    sign_string: str('sign_string').toLowerCase()
  };
}

export function computeClickSign(params: ClickWebhookParams, secretKey: string): string {
  // Official Click spec:
  // Prepare (action=0): md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id + amount + action + sign_time)
  // Complete (action=1): md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id + merchant_prepare_id + amount + action + sign_time)
  const payload =
    params.action === '1'
      ? `${params.click_trans_id}${params.service_id}${secretKey}${params.merchant_trans_id}${params.merchant_prepare_id}${params.amount}${params.action}${params.sign_time}`
      : `${params.click_trans_id}${params.service_id}${secretKey}${params.merchant_trans_id}${params.amount}${params.action}${params.sign_time}`;
  return md5Hex(payload);
}

export function verifyClickSignature(
  params: ClickWebhookParams,
  secretKey: string,
  expectedServiceId?: string
): boolean {
  if (!secretKey || !params.sign_string) return false;
  if (expectedServiceId && params.service_id !== expectedServiceId) return false;
  if (!params.click_trans_id || !params.service_id || !params.merchant_trans_id || !params.sign_time) {
    return false;
  }
  const expected = computeClickSign(params, secretKey);
  return constantTimeEqual(params.sign_string.toLowerCase(), expected);
}

/** Converts Click UZS amount (in som, e.g. "15000.00") to integer tiyin (1500000). */
export function parseUzsSomToTiyin(amount: string | number): number | null {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const tiyin = Math.round(num * 100);
  return Number.isSafeInteger(tiyin) && tiyin > 0 ? tiyin : null;
}

// ---------------------------------------------------------------------
// Uzum Pay webhook helpers
// ---------------------------------------------------------------------
export async function verifyUzumSignature(
  secret: string,
  signatureHeader: string,
  rawBody: string
): Promise<boolean> {
  if (!secret || !signatureHeader) return false;
  const normalized = signatureHeader.trim().toLowerCase().replace(/^sha256=/, '');
  const expected = await hmacSha256Hex(secret, rawBody);
  return constantTimeEqual(normalized, expected);
}

export type NormalizedAction = 'succeeded' | 'failed' | 'refunded' | 'ignore';

export function normalizeUzumEvent(payload: Record<string, unknown>): {
  eventId: string;
  eventType: string;
  action: NormalizedAction;
  orderId: string;
  providerTxnId: string;
  amountMinor: number;
  currency: string;
  reason: string;
} {
  const rawStatus = String(payload.status ?? payload.event_type ?? payload.type ?? '').toLowerCase();
  let action: NormalizedAction = 'ignore';
  if (
    rawStatus === 'payment.succeeded' ||
    rawStatus === 'succeeded' ||
    rawStatus === 'paid' ||
    rawStatus === 'completed' ||
    rawStatus === 'confirmed'
  ) {
    action = 'succeeded';
  } else if (
    rawStatus === 'payment.failed' ||
    rawStatus === 'payment.cancelled' ||
    rawStatus === 'failed' ||
    rawStatus === 'cancelled' ||
    rawStatus === 'canceled' ||
    rawStatus === 'declined'
  ) {
    action = 'failed';
  } else if (
    rawStatus === 'payment.refunded' ||
    rawStatus === 'refunded' ||
    rawStatus === 'reversed'
  ) {
    action = 'refunded';
  }

  const orderId = String(payload.order_id ?? payload.orderId ?? payload.merchant_order_id ?? '').trim();
  const providerTxnId = String(
    payload.provider_txn_id ?? payload.transId ?? payload.transaction_id ?? payload.id ?? ''
  ).trim();
  const eventId = String(payload.event_id ?? payload.id ?? providerTxnId).trim();
  const amountMinor = Math.round(Number(payload.amount_minor ?? payload.amount ?? 0));
  const currency = String(payload.currency ?? 'UZS').toUpperCase();
  const reason = String(payload.reason ?? rawStatus ?? 'uzum_webhook');

  return {
    eventId,
    eventType: rawStatus || action,
    action,
    orderId,
    providerTxnId: providerTxnId || eventId,
    amountMinor,
    currency,
    reason
  };
}

// ---------------------------------------------------------------------
// Stripe webhook helpers (supports key rotation & replay window check)
// ---------------------------------------------------------------------
export async function verifyStripeSignature(
  secret: string,
  header: string,
  rawBody: string,
  nowUnixSec = Math.floor(Date.now() / 1000),
  toleranceSec = 300
): Promise<boolean> {
  if (!secret || !header) return false;
  let timestamp = '';
  const v1Sigs: string[] = [];

  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === 't') timestamp = v;
    if (k === 'v1' && v) v1Sigs.push(v.toLowerCase());
  }

  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || v1Sigs.length === 0) return false;
  if (Math.abs(nowUnixSec - tsNum) > toleranceSec) return false;

  const expected = await hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  return v1Sigs.some((sig) => constantTimeEqual(sig, expected));
}

export function normalizeStripeEvent(payload: Record<string, unknown>): {
  eventId: string;
  eventType: string;
  action: NormalizedAction;
  orderId: string;
  providerTxnId: string;
  amountMinor: number;
  currency: string;
  reason: string;
} {
  const eventId = String(payload.id ?? payload.event_id ?? '').trim();
  const eventType = String(payload.type ?? payload.event_type ?? '').trim();
  const dataWrap = (payload.data as Record<string, unknown> | undefined) ?? undefined;
  const obj = (dataWrap?.object as Record<string, unknown> | undefined) ?? payload;
  const meta = (obj.metadata as Record<string, unknown> | undefined) ?? {};

  let action: NormalizedAction = 'ignore';
  if (eventType === 'checkout.session.completed' || eventType === 'payment_intent.succeeded' || eventType === 'payment.succeeded') {
    action = 'succeeded';
  } else if (
    eventType === 'checkout.session.expired' ||
    eventType === 'payment_intent.payment_failed' ||
    eventType === 'payment_intent.canceled' ||
    eventType === 'payment.failed' ||
    eventType === 'payment.cancelled'
  ) {
    action = 'failed';
  } else if (eventType === 'charge.refunded' || eventType === 'payment.refunded') {
    action = 'refunded';
  }

  const orderId = String(
    meta.order_id ?? obj.client_reference_id ?? payload.order_id ?? ''
  ).trim();
  const providerTxnId = String(
    obj.payment_intent ?? obj.id ?? payload.provider_txn_id ?? eventId
  ).trim();
  const amountMinor = Math.round(
    Number(
      obj.amount_total ??
        obj.amount_received ??
        obj.amount_refunded ??
        obj.amount ??
        payload.amount_minor ??
        0
    )
  );
  const currency = String(obj.currency ?? payload.currency ?? 'USD').toUpperCase();
  const lastErr = obj.last_payment_error as Record<string, unknown> | undefined;
  const reason = String(lastErr?.message ?? payload.reason ?? eventType);

  return {
    eventId,
    eventType,
    action,
    orderId,
    providerTxnId: providerTxnId || eventId,
    amountMinor,
    currency,
    reason
  };
}

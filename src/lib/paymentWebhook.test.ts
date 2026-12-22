import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  computeClickSign,
  constantTimeEqual,
  extractPaymeOrderId,
  hmacSha256Hex,
  isValidUuid,
  mapPaymeState,
  md5Hex,
  normalizeStripeEvent,
  normalizeUzumEvent,
  parseClickParams,
  parseUzsSomToTiyin,
  verifyClickSignature,
  verifyPaymeAuthHeader,
  verifyStripeSignature,
  verifyUzumSignature
} from '../../supabase/functions/payment-webhook/providers.ts';

describe('Payment webhook cryptographic helpers & adapters', () => {
  it('matches Node built-in MD5 digest byte-for-byte including UTF-8 input', () => {
    const samples = [
      '',
      'abc',
      '12345|6789|secret|order-1|15000.00|0|2026-12-22 10:00:00',
      'Pushup Legends — O‘zbekiston to‘lov'
    ];
    for (const s of samples) {
      const expected = createHash('md5').update(s, 'utf8').digest('hex');
      assert.equal(md5Hex(s), expected, `MD5 mismatch for: ${s}`);
    }
  });

  it('validates constant-time equality and UUID format', () => {
    assert.equal(constantTimeEqual('abc123', 'abc123'), true);
    assert.equal(constantTimeEqual('abc123', 'abc124'), false);
    assert.equal(constantTimeEqual('abc', 'abcd'), false);

    assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
    assert.equal(isValidUuid('not-a-uuid'), false);
    assert.equal(isValidUuid(''), false);
  });

  it('verifies Payme Basic Auth and extracts order_id cleanly', () => {
    const header = 'Basic ' + btoa('Paycom:test_payme_key');
    assert.equal(verifyPaymeAuthHeader(header, 'test_payme_key'), true);
    assert.equal(verifyPaymeAuthHeader(header, 'wrong_key'), false);
    assert.equal(verifyPaymeAuthHeader('Bearer abc', 'test_payme_key'), false);

    assert.equal(
      extractPaymeOrderId({ account: { order_id: '550e8400-e29b-41d4-a716-446655440000' } }),
      '550e8400-e29b-41d4-a716-446655440000'
    );
    assert.equal(mapPaymeState('paid'), 2);
    assert.equal(mapPaymeState('pending'), 1);
    assert.equal(mapPaymeState('refunded'), -2);
    assert.equal(mapPaymeState('failed'), -1);
  });

  it('verifies Click Prepare (action=0) and Complete (action=1) MD5 signatures', () => {
    const secret = 'click_test_secret';
    const base = {
      click_trans_id: '987654321',
      service_id: '12345',
      click_paydoc_id: '111',
      merchant_trans_id: '550e8400-e29b-41d4-a716-446655440000',
      merchant_prepare_id: '',
      amount: '15000.00',
      action: '0',
      error: '0',
      error_note: 'Success',
      sign_time: '2026-12-22 10:00:00'
    };

    const prepareSign = computeClickSign(parseClickParams({ ...base, sign_string: '' }), secret);
    const prepareParams = parseClickParams({ ...base, sign_string: prepareSign });
    assert.equal(verifyClickSignature(prepareParams, secret, '12345'), true);
    assert.equal(verifyClickSignature(prepareParams, secret, '99999'), false);
    assert.equal(verifyClickSignature({ ...prepareParams, amount: '100.00' }, secret), false);

    const completeBase = { ...base, action: '1', merchant_prepare_id: base.merchant_trans_id };
    const completeSign = computeClickSign(parseClickParams({ ...completeBase, sign_string: '' }), secret);
    const completeParams = parseClickParams({ ...completeBase, sign_string: completeSign });
    assert.equal(verifyClickSignature(completeParams, secret, '12345'), true);
    assert.equal(verifyClickSignature({ ...completeParams, merchant_prepare_id: 'tampered' }, secret), false);

    assert.equal(parseUzsSomToTiyin('15000.00'), 1500000);
    assert.equal(parseUzsSomToTiyin(25000), 2500000);
    assert.equal(parseUzsSomToTiyin('0'), null);
    assert.equal(parseUzsSomToTiyin('-50'), null);
  });

  it('verifies Uzum HMAC-SHA256 signatures and normalizes status events', async () => {
    const secret = 'uzum_test_secret';
    const raw = JSON.stringify({
      id: 'uz_evt_1',
      status: 'COMPLETED',
      order_id: '550e8400-e29b-41d4-a716-446655440000',
      amount_minor: 1500000,
      currency: 'uzs'
    });
    const sig = await hmacSha256Hex(secret, raw);
    assert.equal(await verifyUzumSignature(secret, sig, raw), true);
    assert.equal(await verifyUzumSignature(secret, `sha256=${sig}`, raw), true);
    assert.equal(await verifyUzumSignature(secret, 'deadbeef', raw), false);

    const evt = normalizeUzumEvent(JSON.parse(raw));
    assert.equal(evt.action, 'succeeded');
    assert.equal(evt.currency, 'UZS');
    assert.equal(evt.amountMinor, 1500000);
  });

  it('verifies Stripe signatures with timestamp replay guard & key rotation', async () => {
    const secret = 'whsec_test_123';
    const now = 1766420000;
    const raw = JSON.stringify({
      id: 'evt_stripe_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_1',
          payment_intent: 'pi_123',
          amount_total: 499,
          currency: 'usd',
          metadata: { order_id: '550e8400-e29b-41d4-a716-446655440000' }
        }
      }
    });
    const validSig = await hmacSha256Hex(secret, `${now}.${raw}`);
    const rotatedHeader = `t=${now},v1=0000deadbeef,v1=${validSig}`;
    assert.equal(await verifyStripeSignature(secret, rotatedHeader, raw, now + 60, 300), true);
    assert.equal(await verifyStripeSignature(secret, rotatedHeader, raw, now + 600, 300), false);
    assert.equal(await verifyStripeSignature(secret, `t=${now},v1=bad`, raw, now, 300), false);

    const evt = normalizeStripeEvent(JSON.parse(raw));
    assert.equal(evt.action, 'succeeded');
    assert.equal(evt.orderId, '550e8400-e29b-41d4-a716-446655440000');
    assert.equal(evt.providerTxnId, 'pi_123');
    assert.equal(evt.amountMinor, 499);
    assert.equal(evt.currency, 'USD');
  });
});

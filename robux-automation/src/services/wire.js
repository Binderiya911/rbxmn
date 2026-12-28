// Wire hosted QPay. Only the server chooses the amount, operator and return URL.
const { randomUUID, createHmac, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { applyConfirmedPayment } = require('./payments');

const apiKey = () => process.env.WIRE_API_KEY?.trim();
const signingKey = () => process.env.WIRE_WEBHOOK_SECRET?.trim();
const hasWebhook = () => /^whsec_\S+$/.test(signingKey() || '');
function siteOrigin() {
  try {
    const url = new URL(process.env.PUBLIC_BASE_URL);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.origin;
  } catch {}
  return null;
}

function isConfigured() {
  return Boolean(/^sk_live_\S+$/.test(apiKey() || '') && hasWebhook() && siteOrigin());
}

async function request(path, body, retryKey) {
  const headers = { Authorization: 'Bearer ' + apiKey() };
  if (body) {
    headers['Content-Type'] = 'application/json';
    headers['Idempotency-Key'] = retryKey;
  }
  const res = await fetch('https://api.wire.mn/v1/' + path, {
    method: body ? 'POST' : 'GET', headers, redirect: 'error',
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000)
  });
  // Never put provider credentials, request config or customer details in logs.
  if (!res.ok) throw new Error('Wire HTTP ' + res.status);
  return res.json();
}

function matchingTarget(row, target) {
  return row && target && row.entity_id === target.id && row.entity_type === target.entity_type &&
    row.owner_id === target.owner_id && row.amount_mnt === target.amount_mnt;
}

function matchesIntent(intent, row) {
  return intent?.object === 'payment_intent' && /^pi_[a-zA-Z0-9_-]+$/.test(intent.id) &&
    (!row.intent_id || intent.id === row.intent_id) &&
    intent.currency === 'MNT' && intent.amount === row.amount_mnt;
}

async function createInvoice(db, order) {
  if (!isConfigured() || !order.reference || !Number.isSafeInteger(order.amountMnt) || order.amountMnt <= 0)
    throw new Error('Invalid Wire configuration or order');
  const returnUrl = siteOrigin() + order.returnPath;
  // If a previously opened intent expired, only the provider can establish
  // cancellation. A browser returning via cancel_url is insufficient.
  for (let attempt = 0; attempt < 2; attempt++) {
    let row = await promisify(db.reserveWireCheckout)({ ...order, returnUrl, retryKey: randomUUID() });
    if (row.entity_id !== order.entityId || row.entity_type !== order.entityType ||
        row.owner_id !== order.ownerId || row.amount_mnt !== order.amountMnt)
      throw new Error('Wire order mismatch');

    const pi = row.intent_id
      ? await request('payment_intents/' + encodeURIComponent(row.intent_id))
      : await request('payment_intents', {
          amount: row.amount_mnt, currency: 'MNT', allowed_operators: ['qpay'],
          description: 'RBX.MN ' + row.payment_reference
        }, 'rbx-pi-' + row.retry_key);
    if (!matchesIntent(pi, row)) throw new Error('Invalid Wire intent');
    if (!row.intent_id) row = await promisify(db.saveWireIntent)(row.id, pi.id);
    if (!row) throw new Error('Wire checkout changed');
    if (pi.status === 'canceled') {
      await promisify(db.cancelWireCheckout)(pi.id);
      continue;
    }
    if (pi.status === 'succeeded' || pi.status === 'processing' || pi.status === 'requires_capture')
      return { processing: true };
    if (!row.checkout_url && pi.status === 'requires_payment_method') {
      const session = await request('checkout/sessions', {
        payment_intent: pi.id, success_url: row.return_url, cancel_url: row.return_url
      }, 'rbx-cs-' + row.retry_key);
      if (session.payment_intent !== pi.id || session.status !== 'open' ||
          !/^cs_[a-zA-Z0-9_-]+$/.test(session.id) ||
          session.url !== 'https://pay.wire.mn/c/' + session.id)
        throw new Error('Invalid Wire checkout');
      row = await promisify(db.saveWireSession)(row.id, session.url);
    }
    if (!row?.checkout_url || !['requires_payment_method', 'requires_action'].includes(pi.status))
      throw new Error('Wire checkout unavailable');
    return { invoiceId: pi.id, followUpLink: row.checkout_url };
  }
  throw new Error('Wire intent expired');
}

// Closes the payment page of an order its buyer is cancelling. False when money
// is already on its way. Our own row stays open on purpose: should the bank let
// a payment through all the same, its webhook still finds the order.
async function closeInvoice(db, reference) {
  const row = await promisify(db.findOpenWireCheckout)(reference);
  if (!row?.intent_id) return true;
  const path = 'payment_intents/' + encodeURIComponent(row.intent_id);
  let pi = await request(path);
  if (!matchesIntent(pi, row)) throw new Error('Invalid Wire intent');
  if (['succeeded', 'processing', 'requires_capture'].includes(pi.status)) return false;
  if (pi.status !== 'canceled') pi = await request(path + '/cancel', {}, 'rbx-cancel-' + randomUUID());
  if (pi.id !== row.intent_id || pi.status !== 'canceled') throw new Error('Wire intent was not canceled');
  return true;
}

// https://docs.wire.mn/en/docs/guides/webhooks
function verify(raw, signature) {
  if (!hasWebhook() || !Buffer.isBuffer(raw) || !signature) return false;
  const parts = signature.split(',').map(part => part.trim());
  const times = parts.filter(part => part.startsWith('t='));
  if (times.length !== 1 || !/^t=\d{1,12}$/.test(times[0])) return false;
  const t = times[0].slice(2);
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(t)) > 300) return false;
  const expected = createHmac('sha256', signingKey()).update(t + '.').update(raw).digest();
  return parts.some(part => /^v1=[a-f0-9]{64}$/i.test(part) &&
    timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex')));
}

async function processEvent(db, event) {
  const intent = event?.data;
  if (event?.type === 'endpoint.verification') return { applied: false, reason: 'VERIFIED' };
  if (event?.type !== 'payment_intent.succeeded') return { applied: false, reason: 'IGNORED' };
  if (intent?.status !== 'succeeded' || !/^pi_[a-zA-Z0-9_-]+$/.test(intent.id))
    return { applied: false, reason: 'INVALID_EVENT' };

  return db.withPaymentTransaction(async tx => {
    const row = await promisify(tx.findWireCheckout)(intent.id);
    if (!row || row.canceled_at || !matchesIntent(intent, row))
      return { applied: false, reason: 'UNMATCHED_INTENT' };
    const target = await promisify(tx.findByPaymentReference)(row.payment_reference);
    if (!matchingTarget(row, target)) return { applied: false, reason: 'ORDER_MISMATCH' };
    return applyConfirmedPayment(tx, {
      provider: 'wire', providerPaymentId: intent.id,
      reference: row.payment_reference, amountMnt: intent.amount
    });
  });
}

module.exports = { isConfigured, hasWebhook, createInvoice, closeInvoice, verify, processEvent };

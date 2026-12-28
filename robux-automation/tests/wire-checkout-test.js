// Exercise the real Express routes, schema, signed raw body and approval ledger.
// Only the Wire transport is simulated. No test key or live traffic is needed.
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { once } = require('node:events');
Object.assign(process.env, {
  DATABASE_URL: '', PGLITE_PATH: '', NODE_ENV: 'test',
  PAYMENT_PROVIDER: 'wire', PUBLIC_BASE_URL: 'https://shop.example',
  WIRE_API_KEY: 'sk_live_localfixture', WIRE_WEBHOOK_SECRET: 'whsec_localfixture',
  BONUM_APP_SECRET: '', BONUM_TERMINAL_ID: '', BONUM_CHECKSUM_KEY: ''
});
const { db, dbHelpers } = require('../src/models/db');
require('./session-fixture');
const app = require('../src/app');
const rewards = require('../src/services/rewards');
const http = global.fetch;
const intents = new Map();
const sessions = new Map();
const keys = new Map();
let failOnce = true;
let failCancel = false;
global.fetch = async (url, options) => {
  const api = 'https://api.wire.mn/v1/';
  assert.ok(url.startsWith(api), 'no external HTTP');
  assert.equal(options.headers.Authorization, 'Bearer sk_live_localfixture');
  assert.equal(options.redirect, 'error');
  const path = url.slice(api.length);
  if (options.method === 'GET') {
    assert.ok(path.startsWith('payment_intents/'));
    return Response.json(intents.get(path.split('/')[1]));
  }
  const key = options.headers['Idempotency-Key'];
  assert.ok(key);
  const body = JSON.parse(options.body);
  if (path.endsWith('/cancel')) {
    const intent = intents.get(path.split('/')[1]);
    if (failCancel) return new Response('', { status:400 });
    intent.status = 'canceled';
    return Response.json(intent);
  }
  if (keys.has(key)) {
    assert.deepEqual(body, keys.get(key).body);
    return Response.json(keys.get(key).result);
  }
  let result;
  if (path === 'payment_intents') {
    assert.deepEqual(body.allowed_operators, ['qpay']);
    assert.equal(body.currency, 'MNT');
    result = { ...body, id:'pi_' + intents.size, object:'payment_intent', status:'requires_payment_method' };
    intents.set(result.id, result);
  } else {
    assert.equal(path, 'checkout/sessions');
    assert.equal(body.success_url, body.cancel_url);
    assert.ok(intents.has(body.payment_intent));
    const id = 'cs_' + sessions.size;
    result = { ...body, id, status:'open', url:'https://pay.wire.mn/c/' + id };
    sessions.set(id, result);
  }
  keys.set(key, {body, result});
  if (failOnce && path === 'checkout/sessions') {
    failOnce = false;
    return new Response('', { status:503 });
  }
  return Response.json(result);
};

async function run() {
  await db.ready();
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const sql = async (q, args = []) => (await db.client.query(q, args)).rows[0];
  let cookie = '';
  const call = (path, body) => http(base + path, {
    method: body ? 'POST' : 'GET', redirect:'manual',
    headers: {cookie, 'user-agent':'Mozilla/5.0 Test Browser', 'content-type':'application/json'},
    body: body ? JSON.stringify(body) : undefined
  });
  const event = (data, { type='payment_intent.succeeded', age=0, corrupt=false } = {}) => {
    const raw = JSON.stringify({ id:'evt_test', object:'event', type, data }, null, 2);
    const t = Math.floor(Date.now()/1000) - age;
    const sig = createHmac('sha256', process.env.WIRE_WEBHOOK_SECRET).update(t + '.' + raw).digest('hex');
    return http(base + '/payments/wire/webhook', {
      method:'POST', body:corrupt ? raw + ' ' : raw,
      headers: { 'content-type':'application/json', 'WirePayment-Signature':'t=' + t + ',v1=' + sig }
    });
  };
  try {
    const info = await (await call('/payments/methods')).json();
    assert.ok(info.wire && info.available && !info.bonum);
    assert.equal((await event({}, {type:'endpoint.verification'})).status, 200);
    assert.equal((await event({}, {age:301})).status, 401);
    assert.equal((await event({}, {age:-310})).status, 401);
    assert.equal((await event({}, {corrupt:true})).status, 401);
    const login = await call('/test-session');
    cookie = login.headers.get('set-cookie').split(';')[0];
    const uid = (await sql('SELECT id FROM users')).id;
    const order = await sql(`INSERT INTO game_passes(user_id,name,price,status,amount_mnt,payment_reference)
      VALUES ($1,'Test',400,'awaiting_payment',18000,'RBX-WIRE01') RETURNING id`, [uid]);
    const route = '/orders/' + order.id + '/checkout';
    const pay = () => call(route, { recipientId:uid, confirmed:true, amountMnt:1 });
    assert.equal((await call(route, {recipientId:uid})).status,409);
    assert.equal((await call(route, {recipientId:uid+1, confirmed:true})).status,409);
    delete process.env.WIRE_API_KEY;
    assert.equal((await pay()).status,503);
    process.env.WIRE_API_KEY = 'sk_live_localfixture';
    assert.equal((await pay()).status,502);
    const invoice = await (await pay()).json();
    assert.equal(invoice.followUpLink, 'https://pay.wire.mn/c/cs_0');
    assert.deepEqual(await (await pay()).json(), invoice);
    assert.equal(sessions.get('cs_0').success_url, 'https://shop.example/#checkout');
    assert.equal(intents.size,1);
    assert.equal(sessions.size,1);
    assert.equal(intents.get('pi_0').amount,18000);
    intents.get('pi_0').status = 'canceled';
    const fresh = await (await pay()).json();
    assert.equal(fresh.invoiceId, 'pi_1');
    const success = id => ({ ...intents.get(id), status:'succeeded', charge:'ch_' + id });
    const paid = success('pi_1');
    for (const bad of [{amount:1},{amount:20000},{currency:'USD'},{status:'processing'},{id:'pi_unknown'},{id:'pi_0'}])
      assert.equal((await (await event({...paid, ...bad})).json()).applied,false);
    await event(paid,{type:'payment_intent.payment_failed'});
    assert.equal((await sql('SELECT status FROM game_passes')).status,'awaiting_payment');
    assert.equal((await sql('SELECT * FROM payments')),undefined);
    // A failed transaction cannot consume the claim permanently.
    const original = dbHelpers.withPaymentTransaction;
    dbHelpers.withPaymentTransaction = work => original(async tx => {
      await work(tx);
      throw new Error('induced failure before commit');
    });
    assert.equal((await event(paid)).status,500);
    dbHelpers.withPaymentTransaction = original;
    assert.equal((await sql('SELECT * FROM payments')),undefined);
    assert.equal((await sql('SELECT status FROM game_passes')).status,'awaiting_payment');
    const callbacks = await Promise.all([event(paid),event(paid)]);
    const results = await Promise.all(callbacks.map(r => r.json()));
    assert.equal(results.filter(r => r.applied).length,1);
    assert.equal((await sql('SELECT status FROM game_passes')).status,'fulfillment_pending');
    assert.equal((await pay()).status,409);
    await rewards.vendor(uid,'pending');
    await rewards.vendor(uid,'approved',1);
    for (const vendor of [false,true]) {
      const {id} = await sql(`INSERT INTO gift_cards(code,robux_amount,price_mnt,payment_reference,purchaser_user_id)
        VALUES ($1,100,4500,$2,$3) RETURNING id`, ['fixture'+vendor, vendor?'RBX-WIRE03':'RBX-WIRE02',uid]);
      const path = vendor ? '/rewards/vendor/'+id+'/pay' : '/gift-cards/'+id+'/checkout';
      const card = await (await call(path,{})).json();
      assert.ok(card.success,JSON.stringify(card));
      const session = sessions.get(card.followUpLink.split('/').pop());
      assert.equal(session.success_url,'https://shop.example'+(vendor ? '/arcade#vendor':'/app#orders'));
      assert.equal((await (await event(success(card.invoiceId))).json()).applied,true);
      assert.equal((await sql('SELECT status FROM gift_cards WHERE id=$1',[id])).status,'approved');
    }
    assert.equal(Number((await sql("SELECT COUNT(*) AS n FROM payments WHERE provider='wire' AND outcome='applied'")).n),3);

    // --- the buyer calls off an unpaid order ---
    let n = 0;
    // This many requests in a minute is a test, not a buyer.
    const { writeLimiter } = require('../src/middleware/anti-scraping');
    const make = async () => (await writeLimiter.resetKey('127.0.0.1'), await sql(`INSERT INTO game_passes(user_id,name,price,status,amount_mnt,payment_reference,delivery_method)
      VALUES ($1,'Test',100,'awaiting_payment',3000,$2,'fruit') RETURNING id`, [uid, 'RBX-CANCEL' + ++n])).id;
    const statusOf = async id => (await sql('SELECT status FROM game_passes WHERE id=$1',[id])).status;
    const cancel = (id, body={confirmed:true}) => call('/orders/'+id+'/cancel', body);
    const open = async id => (await (await call('/orders/'+id+'/checkout', {recipientId:uid, confirmed:true})).json()).invoiceId;

    const never = await make();
    assert.equal((await cancel(never,{})).status,400);
    assert.equal((await cancel(never)).status,200, 'never went to pay');
    assert.equal(await statusOf(never),'cancelled');
    assert.equal((await cancel(never)).status,200, 'twice is the same');
    assert.equal((await call('/orders/'+never+'/checkout',{recipientId:uid,confirmed:true})).status,409, 'cannot be paid any more');

    const opened = await make(), openedIntent = await open(opened);
    failCancel = true;
    assert.equal((await cancel(opened)).status,502);
    assert.equal(await statusOf(opened),'awaiting_payment','Wire refused, so nothing changed');
    failCancel = false;
    assert.equal((await cancel(opened)).status,200);
    assert.equal(intents.get(openedIntent).status,'canceled','the QPay page is closed too');

    // The bank let it through all the same: they paid, so they are served.
    assert.equal((await (await event(success(openedIntent))).json()).applied,true);
    assert.equal(await statusOf(opened),'fulfillment_pending');
    assert.equal((await cancel(opened)).status,409);

    for (const busy of ['processing','succeeded']) {
      const id = await make();
      intents.get(await open(id)).status = busy;
      assert.equal((await cancel(id)).status,409,busy);
      assert.equal(await statusOf(id),'awaiting_payment');
    }
    const short = await make();
    await sql("INSERT INTO payments(provider,provider_payment_id,payment_reference,amount_mnt,outcome) VALUES('bonum','x',$1,1,'rejected')",['RBX-CANCEL'+n]);
    assert.equal((await cancel(short)).status,409,'part of the money is already here');
    const other = await sql("INSERT INTO users(username) VALUES('other') RETURNING id");
    const theirs = await make();
    await sql('UPDATE game_passes SET user_id=$1 WHERE id=$2',[other.id,theirs]);
    assert.equal((await cancel(theirs)).status,404);
    assert.equal(await statusOf(theirs),'awaiting_payment');
    assert.equal((await call('/logout',{})).status,200);
    assert.equal((await cancel(theirs)).status,401,'logged out');
    console.log('Wire QPay checkout, intent retries, signed callbacks, rollback, replay, gifts and vendors passed');
  } finally {
    global.fetch = http;
    server.close();
  }
}
run().catch(e=>{ console.error(e); process.exit(1); }).finally(()=>db.client.close());

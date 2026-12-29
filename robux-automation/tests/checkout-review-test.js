// In-process local routes only. No Roblox requests or payment credentials.
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
delete process.env.DATABASE_URL;
delete process.env.PGLITE_PATH;
delete process.env.ARCADE_GAMES_ENABLED;
process.env.NODE_ENV = 'test';

async function test() {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { userId: 42 }; next(); });
  const stub = (_req, res) => res.sendStatus(204);
  const controller = new Proxy({}, { get: () => stub });
  const controllers = {
    gamepassController: controller, transactionController: controller,
    paymentController: controller, giftCardController: controller
  };
  require('../src/routes/rewards')(app, controllers, { requireAdminAuth: stub });
  require('../src/routes/orders')(app, controllers);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const post = (path, body) => fetch('http://127.0.0.1:' + server.address().port + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  });
  try {
    for (const path of ['start','finish','vehicles','parts']) {
      const response = await post('/rewards/' + path, {});
      assert.equal(response.status,403);
      assert.equal((await response.json()).code,'COMING_SOON');
    }
    for (const path of ['/create-gamepass','/create-group-order','/create-robux-send-order','/orders/1/bonum-invoice']) {
      const response = await post(path, {recipientId:41, confirmed:true});
      assert.equal(response.status,409);
      assert.equal((await response.json()).reason,'account_changed');
    }
    const invoice = '/orders/1/bonum-invoice';
    assert.equal((await post(invoice, {recipientId:42})).status,409);
    assert.equal((await post(invoice, {recipientId:'42',confirmed:true})).status,204);
    const {statusView} = await import('../public/js/storefront/order-status-view.js');
    const queue = statusView('fulfillment_pending','gamepass');
    assert.equal(queue.terminal,undefined);
    assert.doesNotMatch(queue.note,/2026/);
    const held = statusView('completed','gamepass','2026-01-01T18:00:00Z');
    assert.match(held.note,/2026-01-07/);
    assert.doesNotMatch(statusView('completed','group').note,/Pending/);
    // format.js asks the browser about reduced motion as it loads.
    globalThis.window = {matchMedia:() => ({matches:false})};
    const {payNotice} = await import('../public/js/storefront/confirm-topup.js');
    assert.match(payNotice('gamepass',true).text,/Анх удаагаа.*5 хоногийн дараа/);
    for (const known of [false,undefined]) {
      assert.doesNotMatch(payNotice('gamepass',known).text,/Анх удаагаа/);
      assert.match(payNotice('gamepass',known).text,/5 хоногийн дараа/);
    }
    for (const method of ['group','robux_send','fruit']) assert.doesNotMatch(payNotice(method,true).text,/5 хоног/);
    assert.match(payNotice('manual').text,/5–6 цагийн дотор/);
    assert.match(statusView('payment_approved','manual').note,/5–6 цагийн дотор/);
    console.log('Coming soon, recipient, checkout confirmation and pending date passed');
  } finally {
    server.close();
  }
}
test().catch(error=>{console.error(error);process.exit(1);});

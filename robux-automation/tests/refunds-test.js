// Local database and loopback requests only. No payment/Roblox clients.
Object.assign(process.env, { DATABASE_URL:'', PGLITE_PATH:'', NODE_ENV:'test' });
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const { db, dbHelpers, driver } = require('../src/models/db');
const orders = require('../src/services/orders');
assert.equal(driver,'pglite');

async function test() {
  await db.ready();
  const query = async (sql, args=[]) => (await db.client.query(sql,args)).rows;
  const [{id:buyer}] = await query("INSERT INTO users(username) VALUES ('TestBuyer') RETURNING id");
  let seq = 0;
  async function fixture(method='gamepass', status='fulfillment_pending') {
    const [row] = await query(`INSERT INTO game_passes
      (user_id,name,price,amount_mnt,payment_reference,delivery_method,status)
      VALUES ($1,'Fixture',400,18000,$2,$3,$4) RETURNING id`,
      [buyer, 'RBX-REFUND' + ++seq, method, status]);
    return row.id;
  }
  const app = express();
  app.use(express.json(),(req,res,next)=>{
    req.session={userId:Number(req.get('buyer')),adminId:Number(req.get('operator'))};
    next();
  });
  require('../src/routes/refunds')(app,{},{
    dbHelpers, requireAdminAuth:(req,res,next)=>req.session.adminId ? next() : res.sendStatus(401)
  });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  async function post(id, action='', proof='', actor=action ? 7 : buyer, confirmed=true) {
    const url='http://127.0.0.1:'+server.address().port+(action?'/admin':'')+'/orders/'+id+'/refund';
    const response=await fetch(url, {
      method:'POST', headers:{'Content-Type':'application/json',[action?'operator':'buyer']:String(actor)},
      body:JSON.stringify({confirmed,action,proof})
    });
    await response.text();
    return response.status;
  }
  try {
    const id = await fixture();
    assert.equal(await post(id,'','',0),401);
    assert.equal(await post(id,'','',buyer+1),404);
    assert.equal(await post(id,'','',buyer,false),400);
    assert.equal(await post(id,'begin','',0),401);
    for (const [method,status] of [['group','completed'],['gamepass','completed'],
      ['gamepass','fulfillment_processing'],['gamepass','awaiting_payment']]) {
      assert.equal(await post(await fixture(method,status)),409);
    }
    assert.deepEqual((await Promise.all([post(id),post(id)])).sort(),[200,409]);
    assert.equal(await orders.claimForFulfillment(dbHelpers,id),false);
    assert.equal(await post(id,'begin'),200);
    assert.equal(await post(id,'refunded','bank-123',8),409);
    assert.equal(await post(id,'refunded','bank-123'),200);
    assert.equal(await post(id,'refunded','bank-123'),409);
    const refunded = await orders.getOrder(dbHelpers,id);
    assert.equal(refunded.status,'refunded');
    assert.ok(refunded.refunded_at);
    assert.equal(await orders.markCompleted(dbHelpers,id),false);
    const audit = await query("SELECT details FROM audit_log WHERE action='refund.refunded'");
    assert.equal(audit.length,1);
    assert.match(JSON.stringify(audit),/bank-123/);
    const sale = await fixture('gamepass','payment_approved');
    assert.equal(await post(sale),200);
    assert.equal(await post(sale,'delivered'),400);
    assert.equal(await post(sale,'delivered','sale-456'),200);
    assert.equal((await orders.getOrder(dbHelpers,sale)).status,'completed');
    const send = await fixture('robux_send');
    assert.equal(await post(send,'account_issue'),200);
    const row = await orders.getOrder(dbHelpers,send);
    const {statusView,canRequestRefund} = await import('../public/js/storefront/order-status-view.js');
    assert.match(statusView(row.status,row.delivery_method,null,row.refund_requested_at).note,/24 .*\d{2}:\d{2}/);
    assert.ok(!canRequestRefund('completed','gamepass','RBX-123'));
    assert.ok(!canRequestRefund('fulfillment_pending','group','RBX-123'));
    assert.ok(canRequestRefund('fulfillment_pending','gamepass','RBX-123'));
    // Even a late inventory update after a successful purchase must keep
    // the delivery lock. A timeout is equally ambiguous. Only an outright "no"
    // from Roblox, which charges nothing, puts the order back in the queue.
    const admin = require('../src/controllers/admin/orders');
    const RobloxGroup = require('../src/services/roblox-group');
    await query("UPDATE users SET roblox_id='555' WHERE id=$1",[buyer]);
    RobloxGroup.getAuthenticatedBotUser = async () => ({robloxId:'1'});
    RobloxGroup.botOwnsGamePass = async () => false;
    const bot = {cookie:'c',roblox_id:'1'};
    const outcomes = [
      [async () => ({purchased:true}), 502, 'fulfillment_processing'],
      [async () => { throw new Error('timeout'); }, 502, 'fulfillment_processing'],
      [async () => { throw Object.assign(new Error('500'),{response:{status:500}}); }, 502, 'fulfillment_processing'],
      [async () => { throw Object.assign(new Error('no'),{code:'PURCHASE_REFUSED'}); }, 409, 'fulfillment_pending']
    ];
    for (const [buy, answer, left] of outcomes) {
      const locked = await fixture();
      await query("UPDATE game_passes SET roblox_gamepass_id='77', listed_price=572 WHERE id=$1",[locked]);
      RobloxGroup.buyGamePass = buy;
      const fake = {
        dbHelpers: {...dbHelpers, getActiveSellerBot:(cb)=>cb(null,bot)},
        RobloxAuth: {getGamePassProductInfo: async () => ({productId:9,priceInRobux:572,sellerId:555,isForSale:true})}
      };
      let status;
      await admin.markOrderPurchased.call(fake,{params:{id:locked}},
        {status(code){status=code;return this;},json(){}});
      assert.equal(status,answer);
      assert.equal((await orders.getOrder(dbHelpers,locked)).status,left);
      if (left === 'fulfillment_processing') assert.equal(await orders.claimForFulfillment(dbHelpers,locked),false);
    }
    const race = await fixture();
    const [code, claimed] = await Promise.all([post(race),orders.claimForFulfillment(dbHelpers,race)]);
    assert.equal(code,claimed ? 409 : 200);
    assert.equal((await orders.getOrder(dbHelpers,race)).status,claimed ? 'fulfillment_processing' : 'refund_requested');
    console.log('Refund permissions, delivery lock, confirmation, audit and deadline passed');
  } finally {
    server.close();
    await db.client.close();
  }
}
test().catch(error=>{console.error(error);process.exit(1);});

// «Энгийн цэнэглэлт» end to end, with Roblox stubbed: the bot has to see the
// pass before anyone is asked to pay, and buys it by itself once they have.
Object.assign(process.env, {
  DATABASE_URL: '', PGLITE_PATH: '', NODE_ENV: 'test', GAMEPASS_ROUTE_ENABLED: '1',
  FACEBOOK_PAGE_URL: 'https://www.facebook.com/test-page'
});
const assert = require('node:assert/strict');
const { db, dbHelpers: realHelpers } = require('../src/models/db');
const RobloxGroup = require('../src/services/roblox-group');
const robuxSend = require('../src/services/robux-send');
const { botSeesPass } = require('../src/services/gamepass-delivery');
const GamePassController = require('../src/controllers/gamepass-controller');
const PaymentController = require('../src/controllers/payment-controller');
const GroupController = require('../src/controllers/group-controller');
const AdminController = require('../src/controllers/admin-controller');

const answer = () => ({
  code: 200, body: null,
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; }
});

(async () => {
  await db.ready();
  const query = async (sql, args = []) => (await db.client.query(sql, args)).rows;
  const [{ id: userId }] = await query("INSERT INTO users(username, roblox_id) VALUES('buyer', '555') RETURNING id");
  await query("INSERT INTO phone_links(user_id, phone_number) VALUES($1, '99112233')", [userId]);
  let bot = { cookie: 'c', roblox_id: '1', username: 'bot', totp_secret: null };
  const dbHelpers = { ...realHelpers, getActiveSellerBot: (cb) => cb(null, bot) };

  // --- Roblox ---
  const made = [];
  const bought = [];
  let game = { status: 'Playable', playable: true };
  let owned = false;
  let refusal = null;
  let product = {};
  let hidden = false;
  const RobloxAuth = {
    getUniverse: async () => ({ visibility: 'PUBLIC', ageRating: 'AGE_RATING_16_PLUS' }),
    createGamePass: async ({ price }) => {
      made.push(price);
      product = { productId: 9, priceInRobux: price, sellerId: 555, isForSale: true };
      return { gamePassId: String(700 + made.length) };
    },
    getGamePassProductInfo: async () => (hidden ? { ...product, isForSale: false } : product)
  };
  RobloxGroup.getPlayability = async () => { if (game instanceof Error) throw game; return game; };
  RobloxGroup.getAuthenticatedBotUser = async () => ({ robloxId: '1' });
  RobloxGroup.botOwnsGamePass = async () => owned;
  RobloxGroup.buyGamePass = async (order) => {
    bought.push(order);
    if (refusal) throw refusal;
    owned = true;
    return { purchased: true };
  };

  // --- does the bot see it? ---
  const pass = { gamePassId: '1', universeId: '2', price: 100 };
  const sees = (tries = 1) => botSeesPass(dbHelpers, RobloxAuth, pass, { tries, delayMs: 0 });
  product = { priceInRobux: 100, isForSale: true };
  assert.equal((await sees()).seen, true);
  product = { priceInRobux: 101, isForSale: true };
  assert.equal((await sees()).seen, false, 'another price is not our pass');
  product = { priceInRobux: 100, isForSale: false };
  assert.equal((await sees()).seen, false);
  product = { priceInRobux: 100, isForSale: true };
  for (const closed of [{ status: 'PrivateGame', playable: false }, null, new Error('Roblox down')]) {
    game = closed;
    assert.equal((await sees()).seen, false, 'cannot open the game, or cannot tell');
  }
  let looks = 0;
  RobloxGroup.getPlayability = async () => ({ status: 'x', playable: (looks += 1) === 2 });
  assert.equal((await sees(3)).seen, true, 'a new pass can take a moment to show');
  RobloxGroup.getPlayability = async () => { if (game instanceof Error) throw game; return game; };
  bot = null;
  assert.equal((await sees()).reason, 'no_bot');
  bot = { cookie: 'c', roblox_id: '1', username: 'bot', totp_secret: null };

  // --- before the payment ---
  const shop = new GamePassController(dbHelpers, RobloxAuth);
  shop.passCheck = { tries: 1 };
  const session = {
    userId, robloxAccessToken: 't', robloxAccessTokenExpiresAt: Date.now() + 3600000, authorizedUniverseIds: ['42']
  };
  const ask = async (handler, robuxAmount = 300) => {
    const res = answer();
    await shop[handler]({ session, body: { robuxAmount } }, res);
    return res;
  };
  const orderCount = async () => Number((await query('SELECT COUNT(*) AS n FROM game_passes'))[0].n);

  game = { status: 'Playable', playable: true };
  hidden = true;
  for (const handler of ['prepareGamePass', 'createGamePass']) {
    const blocked = await ask(handler);
    assert.equal(blocked.code, 409);
    assert.equal(blocked.body.reason, 'bot_cannot_see');
  }
  assert.equal(await orderCount(), 0, 'no order for a pass the bot cannot see');
  assert.equal(made.length, 1, 'trying again reuses the pass');

  hidden = false;
  assert.deepEqual((await ask('prepareGamePass')).body, { success: true });
  assert.equal(await orderCount(), 0, 'checking places no order');
  const created = await ask('createGamePass');
  assert.equal(created.code, 200);
  assert.equal(created.body.gamePassId, '701');
  assert.equal(made.length, 1);
  assert.equal(session.preparedPass, undefined, 'one pass, one order');
  assert.equal((await ask('prepareGamePass')).body.orderId, created.body.orderId, 'an open order comes back instead');

  RobloxAuth.createGamePass = async () => { throw Object.assign(new Error('x'), { response: { status: 403, data: {} } }); };
  await query("UPDATE game_passes SET status = 'failed'");
  assert.equal((await ask('prepareGamePass')).body.reason, 'pass_failed');

  const stranger = answer();
  await shop.prepareGamePass({ session: {}, body: { robuxAmount: 300 } }, stranger);
  assert.equal(stranger.code, 401);

  // --- after the payment ---
  const payments = new PaymentController(dbHelpers, RobloxAuth);
  const orderId = created.body.orderId;
  const paid = async () => {
    await query("UPDATE game_passes SET status = 'fulfillment_pending', fulfillment_error = NULL WHERE id = $1", [orderId]);
    owned = false;
    bought.length = 0;
    await payments.deliverIfApproved({ applied: true, entityType: 'order', entityId: orderId }, 'Test');
    return (await query('SELECT status, fulfillment_error FROM game_passes WHERE id = $1', [orderId]))[0];
  };
  assert.equal((await paid()).status, 'completed');
  assert.equal(bought.length, 1);
  assert.equal(bought[0].expectedPrice, made[0]);
  await payments.deliverIfApproved({ applied: false, duplicate: true }, 'Test');
  await payments.deliverIfApproved({ applied: true, entityType: 'order', entityId: orderId }, 'Test');
  assert.equal(bought.length, 1, 'a repeated callback buys nothing');

  refusal = Object.assign(new Error('Roblox said no'), { code: 'PURCHASE_REFUSED' });
  let left = await paid();
  assert.equal(left.status, 'fulfillment_pending', 'refused: over to an admin');
  assert.match(left.fulfillment_error, /Roblox said no/);
  refusal = new Error('timeout');
  assert.equal((await paid()).status, 'fulfillment_processing', 'unclear: locked');
  refusal = null;
  product = { ...product, priceInRobux: 99999 };
  left = await paid();
  assert.equal(left.status, 'fulfillment_pending');
  assert.equal(bought.length, 0, 'a raised price is never paid');
  product = { ...product, priceInRobux: made[0], sellerId: 666 };
  assert.equal((await paid()).status, 'fulfillment_pending');
  assert.equal(bought.length, 0, 'nor someone else\'s pass');
  product = { ...product, sellerId: 555 };
  const [{ n: automatic }] = await query("SELECT COUNT(*) AS n FROM audit_log WHERE details::text LIKE '%automatic%'");
  assert.equal(Number(automatic), 5, 'every automatic attempt is on record');

  // --- pay now, an admin sets it up ---
  await query("UPDATE game_passes SET status = 'failed'");
  const manual = await ask('createManualOrder');
  assert.equal(manual.body.deliveryMethod, 'manual');
  delete process.env.FACEBOOK_PAGE_URL;
  await query("UPDATE game_passes SET status = 'failed'");
  assert.equal((await ask('createManualOrder')).code, 503, 'nowhere to send the code');

  // --- trying a pass as the bot, from the dashboard ---
  const admin = new AdminController(dbHelpers, null, null, RobloxAuth);
  const call = async (handler, req) => {
    const res = answer();
    await admin[handler]({ session: {}, params: {}, query: {}, body: {}, ...req }, res);
    return res;
  };
  const realFriend = robuxSend.friendStatus;
  robuxSend.friendStatus = async () => 'Friends';
  product = { productId: 9, priceInRobux: 5, sellerId: 555, isForSale: true };
  const check = await call('checkBotPass', { params: { passId: '7' }, query: { universeId: '42' } });
  assert.equal(check.body.friend, 'Friends');
  assert.equal(check.body.game.playable, true);
  assert.doesNotMatch(JSON.stringify(check.body), /cookie/);
  assert.equal((await call('checkBotPass', { params: { passId: '7x' } })).code, 400);
  bought.length = 0;
  const buy = (expectedPrice) => call('buyBotPass', { params: { passId: '7' }, body: { expectedPrice } });
  assert.equal((await buy(6)).code, 409, 'the price moved');
  assert.equal((await buy(500)).code, 400, 'too much for a test');
  assert.equal((await buy(undefined)).code, 400);
  assert.equal(bought.length, 0);
  assert.equal((await buy(5)).code, 200);
  assert.equal(bought.length, 1);
  refusal = Object.assign(new Error('Request failed'), { code: 'ERR_BAD_REQUEST', response: { status: 403, data: { message: 'why' } } });
  assert.match((await buy(5)).body.error, /403.*why/);
  robuxSend.friendStatus = realFriend;

  // --- the bot takes up a friend request on the call every page makes ---
  const realAccept = robuxSend.acceptWaitingFriend;
  const asked = [];
  robuxSend.acceptWaitingFriend = async (_, id) => { asked.push(id); };
  await new GroupController(dbHelpers).getFulfillmentRoute({ session }, answer());
  robuxSend.acceptWaitingFriend = realAccept;
  assert.deepEqual(asked.map(String), ['555']);

  console.log('Game pass visibility, automatic purchase and admin setup tests passed.');
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });

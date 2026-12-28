const assert = require('assert');
const axios = require('axios');
const RobloxGroup = require('../src/services/roblox-group');
const robuxSend = require('../src/services/robux-send');
const GamePassController = require('../src/controllers/gamepass-controller');

// Robux Send spends the bot's own, hard-capped Roblox allowance, and a paid
// order the bot cannot deliver is the worst outcome this route has. So the
// tests below are the ways an order could get created that should not be.

function createStubDb({ settings = {}, sums = {}, completed = false, friendBot = true } = {}) {
  const state = { created: [], settings: { ...settings } };
  return {
    state,
    getSetting(key, callback) {
      callback(null, key in state.settings ? { value: state.settings[key] } : null);
    },
    setSetting(key, value, callback) { state.settings[key] = value; callback(null); },
    // sums: { buyer, botDay, botMonth } — told apart by userId and window.
    sumRobuxSendSince(userId, sinceIso, callback) {
      const ageMs = Date.now() - new Date(sinceIso).getTime();
      if (userId !== null) return callback(null, sums.buyer || 0);
      callback(null, ageMs < 2 * 24 * 60 * 60 * 1000 ? (sums.botDay || 0) : (sums.botMonth || 0));
    },
    sumUnsentGroupRobux(callback) { callback(null, sums.unsent || 0); },
    hasCompletedOrder(userId, callback) { callback(null, Boolean(completed)); },
    // completed: false, or how many days ago the first order was delivered.
    getFirstCompletedOrderAt(userId, callback) {
      const days = completed === true ? 30 : completed;
      callback(null, days === false ? null : new Date(Date.now() - days * 86400000).toISOString());
    },
    getPhoneLinkByUserId(userId, callback) { callback(null, { phone: '99112233' }); },
    getActiveOrderForUser(userId, callback) { callback(null, null); },
    getActiveSellerBot(callback) {
      callback(null, friendBot ? { id: 1, roblox_id: '9001', username: 'rbxbot', cookie: 'c', totp_secret: null } : null);
    },
    getUserById(id, callback) { callback(null, { id, roblox_id: '555' }); },
    listActiveBankAccounts(callback) { callback(null, []); },
    createRobuxSendOrder(...args) {
      const callback = args.pop();
      const [userId, desiredRobux, amountMnt, , paymentReference, deliveredRobux] = args;
      const row = { id: 77, userId, desiredRobux, amountMnt, paymentReference, deliveredRobux };
      state.created.push(row);
      callback(null, row);
    },
    isPaymentReferenceTaken(reference, callback) { callback(null, false); }
  };
}

function fakeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function controllerWith(db, deliveredRobux) {
  const controller = new GamePassController(db, {});
  controller.quotePackage = async () => ({
    desiredRobux: deliveredRobux,
    deliveredRobux,
    terms: { active: false },
    referralBonusRobux: 0,
    amountMnt: deliveredRobux * 45,
    ratePer100Mnt: 4500,
    bonusPercent: 0,
    event: null
  });
  return controller;
}

async function placeOrder(db, robux) {
  const res = fakeRes();
  await controllerWith(db, robux).createRobuxSendOrder({ body: { packageId: 1 }, session: { userId: 7 } }, res);
  return res;
}

async function withFriendship(answer, fn) {
  const original = robuxSend.ensureFriendship;
  robuxSend.ensureFriendship = async () => answer;
  try { return await fn(); } finally { robuxSend.ensureFriendship = original; }
}

// ---------------------------------------------------------------------------

async function testDefaultsAndOverrides() {
  const limits = await robuxSend.getLimits(createStubDb());
  assert.deepEqual(limits, { maxPerOrder: 500, buyerMonthlyCap: 1000, botDailyCap: 5000, botMonthlyCap: 10000 });

  const custom = await robuxSend.getLimits(createStubDb({ settings: { robux_send_max_per_order: '300' } }));
  assert.equal(custom.maxPerOrder, 300);
  console.log('  ✓ limits default to Roblox Plus caps and can be overridden');
}

async function testAvailableIsTheTightestCap() {
  const db = createStubDb({ sums: { buyer: 800, botDay: 4900, botMonth: 2000 } });
  const usage = await robuxSend.getUsage(db, 7);
  assert.equal(usage.buyerRemaining, 200);
  assert.equal(usage.botRemainingToday, 100);
  assert.equal(usage.available, 100, 'the smallest remaining cap wins');
  console.log('  ✓ the largest allowed order is the tightest of all four caps');
}

async function testOrderWithinCapsAndFriendIsCreated() {
  const db = createStubDb();
  const res = await withFriendship('friends', () => placeOrder(db, 400));
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.deliveryMethod, 'robux_send');
  assert.equal(db.state.created.length, 1);
  console.log('  ✓ an order within the caps from a friend of the bot is created');
}

async function testOverPerOrderCapRefused() {
  const db = createStubDb();
  const res = await withFriendship('friends', () => placeOrder(db, 600));
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, 'robux_send_limit');
  assert.equal(db.state.created.length, 0);
  console.log('  ✓ more than 500 Robux in one order is refused');
}

async function testBuyerMonthlyCapRefused() {
  const db = createStubDb({ sums: { buyer: 900 } });
  const res = await withFriendship('friends', () => placeOrder(db, 200));
  assert.equal(res.statusCode, 409);
  assert.match(res.body.error, /100 Robux/);
  assert.equal(db.state.created.length, 0);
  console.log('  ✓ a buyer past their monthly allowance is refused');
}

async function testBotBudgetRefused() {
  const db = createStubDb({ sums: { botMonth: 9950 } });
  const res = await withFriendship('friends', () => placeOrder(db, 100));
  assert.equal(res.statusCode, 409);
  assert.equal(db.state.created.length, 0);
  console.log('  ✓ an order the bot has no budget left for is refused');
}

async function testNotFriendsRefused() {
  const db = createStubDb();
  const res = await withFriendship('not_friends', () => placeOrder(db, 100));
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.reason, 'not_friends');
  assert.ok(res.body.botProfileUrl.includes('9001'), 'tells the buyer who to friend');
  assert.equal(db.state.created.length, 0);
  console.log('  ✓ a buyer who is not the bot\'s friend cannot order');
}

async function testFriendCheckFailureFailsClosed() {
  const db = createStubDb();
  const original = robuxSend.ensureFriendship;
  robuxSend.ensureFriendship = async () => { throw new Error('Roblox down'); };
  try {
    const res = await placeOrder(db, 100);
    assert.equal(res.statusCode, 502);
    assert.equal(db.state.created.length, 0);
  } finally {
    robuxSend.ensureFriendship = original;
  }
  console.log('  ✓ if Roblox cannot confirm the friendship, no order is created');
}

async function testNoBotRefused() {
  const db = createStubDb({ friendBot: false });
  const res = await placeOrder(db, 100);
  assert.equal(res.statusCode, 503);
  assert.equal(db.state.created.length, 0);
  console.log('  ✓ no configured bot means no Robux Send orders');
}

async function testEnsureFriendshipAcceptsPendingRequest() {
  const originalGet = axios.get;
  const originalCsrf = RobloxGroup.withCsrf;
  let accepted = null;
  axios.get = async (url) => {
    assert.ok(url.includes('/v1/users/9001/friends/statuses'));
    return { data: { data: [{ id: 555, status: 'RequestReceived' }] } };
  };
  RobloxGroup.withCsrf = async (cookie, send) => {
    const originalPost = axios.post;
    axios.post = async (url) => { accepted = url; return { data: {} }; };
    try { return await send('tok', {}); } finally { axios.post = originalPost; }
  };
  try {
    const result = await robuxSend.ensureFriendship({ roblox_id: '9001', cookie: 'c' }, '555');
    assert.equal(result, 'friends');
    assert.ok(accepted.includes('/v1/users/555/accept-friend-request'), 'the bot accepts the buyer\'s request');
  } finally {
    axios.get = originalGet;
    RobloxGroup.withCsrf = originalCsrf;
  }

  axios.get = async () => ({ data: { data: [{ id: 555, status: 'NotFriends' }] } });
  try {
    assert.equal(await robuxSend.ensureFriendship({ roblox_id: '9001', cookie: 'c' }, '555'), 'not_friends');
  } finally {
    axios.get = originalGet;
  }
  console.log('  ✓ a pending friend request to the bot is accepted automatically');
}

// Every visit by a signed-in customer takes up their request, once a minute,
// and a Roblox failure never reaches the page.
async function testVisitAcceptsWaitingFriend() {
  const original = { get: axios.get, post: axios.post, csrf: RobloxGroup.withCsrf, error: console.error };
  let lookups = 0;
  const accepted = [];
  axios.get = async (url, options) => {
    lookups += 1;
    if (options.params.userIds === '777') throw new Error('Roblox down');
    return { data: { data: [{ id: Number(options.params.userIds), status: 'RequestReceived' }] } };
  };
  axios.post = async (url) => { accepted.push(url); return { data: {} }; };
  RobloxGroup.withCsrf = async (cookie, send) => send('tok', {});
  console.error = () => {};
  const db = { getActiveSellerBot: (cb) => cb(null, { roblox_id: '9001', cookie: 'c' }) };
  try {
    assert.equal(await robuxSend.acceptWaitingFriend(db, '556', 1000), 'friends');
    assert.equal(await robuxSend.acceptWaitingFriend(db, '556', 30000), null, 'polling does not ask again');
    assert.equal(lookups, 1);
    assert.equal(await robuxSend.acceptWaitingFriend(db, '556', 62000), 'friends');
    assert.deepEqual([...new Set(accepted)], ['https://friends.roblox.com/v1/users/556/accept-friend-request']);
    assert.equal(await robuxSend.acceptWaitingFriend(db, '777', 1000), null, 'a Roblox failure is swallowed');
    assert.equal(await robuxSend.acceptWaitingFriend(db, '9001', 1000), null, 'the bot is not its own friend');
    assert.equal(await robuxSend.acceptWaitingFriend({ getActiveSellerBot: (cb) => cb(null, undefined) }, '558', 1000), null);
    assert.equal(lookups, 3);
  } finally {
    axios.get = original.get;
    axios.post = original.post;
    RobloxGroup.withCsrf = original.csrf;
    console.error = original.error;
  }
  console.log('  ✓ a visit accepts the customer\'s waiting friend request');
}

// Roblox's payout answer decides, not this site's order history: many buyers
// joined the group long before the site existed.
async function testShuurhaiFollowsRoblox() {
  const real = { ...{ isGroupMember: RobloxGroup.isGroupMember, getPayoutEligibility: RobloxGroup.getPayoutEligibility, getGroupFunds: RobloxGroup.getGroupFunds } };
  RobloxGroup.getGroupFunds = async () => 150;
  const place = async (member, payout, robloxId, unsent = 0) => {
    const db = createStubDb({ sums: { unsent }, completed: false, settings: { group_id: '123', group_membership_days: '14' } });
    const joined = { user_id: 7, joined_at: new Date(Date.now() - 3 * 86400000).toISOString(), source: 'audit_log' };
    Object.assign(db, {
      getUserById: (id, cb) => cb(null, { id, roblox_id: robloxId }),
      getGroupMembership: (u, g, cb) => cb(null, member ? joined : null),
      touchGroupMembership: (u, g, cb) => cb(null),
      createGroupOrder: (...args) => { db.state.created.push(args); args.pop()(null, { id: 5 }); }
    });
    RobloxGroup.isGroupMember = async () => member;
    RobloxGroup.getPayoutEligibility = async () => payout;
    const res = fakeRes();
    const controller = controllerWith(db, 100);
    controller.attachReferralToOrder = async () => {};
    await controller.createGroupOrder({ body: { robuxAmount: 100 }, session: { userId: 7 } }, res);
    return { res, created: db.state.created.length };
  };
  try {
    const open = await place(true, 'Eligible', '601');
    assert.equal(open.res.statusCode, 200, JSON.stringify(open.res.body));
    assert.equal(open.created, 1, 'no earlier order here is needed');
    const tooBig = await place(true, 'Eligible', '604', 100);
    assert.equal(tooBig.res.statusCode, 409);
    assert.equal(tooBig.res.body.reason, 'group_balance_low');
    assert.equal(tooBig.created, 0, 'an order the group cannot cover is never created');
    for (const [member, payout, id] of [[true, 'PayoutRestricted', '602'], [false, 'NotInGroup', '603']]) {
      const refused = await place(member, payout, id);
      assert.equal(refused.res.statusCode, 403);
      assert.equal(refused.created, 0);
    }
  } finally { Object.assign(RobloxGroup, real); }
  console.log('  ✓ Шуурхай opens when Roblox says the account can be paid, and only then');
}

async function testSetLimitsValidates() {
  const db = createStubDb();
  await assert.rejects(() => robuxSend.setLimits(db, { maxPerOrder: -5 }), /буруу/);
  const saved = await robuxSend.setLimits(db, { botMonthlyCap: 20000 });
  assert.equal(saved.botMonthlyCap, 20000);
  console.log('  ✓ admin limit changes are validated and saved');
}

async function run() {
  await testDefaultsAndOverrides();
  await testAvailableIsTheTightestCap();
  await testOrderWithinCapsAndFriendIsCreated();
  await testOverPerOrderCapRefused();
  await testBuyerMonthlyCapRefused();
  await testBotBudgetRefused();
  await testNotFriendsRefused();
  await testFriendCheckFailureFailsClosed();
  await testNoBotRefused();
  await testEnsureFriendshipAcceptsPendingRequest();
  await testVisitAcceptsWaitingFriend();
  await testShuurhaiFollowsRoblox();
  await testSetLimitsValidates();
  console.log('Robux Send tests passed');
}

run().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);

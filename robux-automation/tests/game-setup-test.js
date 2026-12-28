// «Шалгаад үргэлжлүүлэх»: nobody goes on with an unfinished game, and what is
// missing is named exactly. Roblox is stubbed.
Object.assign(process.env, { DATABASE_URL: '', PGLITE_PATH: '', NODE_ENV: 'test', GAMEPASS_ROUTE_ENABLED: '1' });
const assert = require('node:assert/strict');
const { db, dbHelpers: realHelpers } = require('../src/models/db');
const RobloxGroup = require('../src/services/roblox-group');
const robuxSend = require('../src/services/robux-send');
const GamePassController = require('../src/controllers/gamepass-controller');

const httpError = (status, method = 'get') => Object.assign(new Error(String(status)), { response: { status }, config: { method } });

(async () => {
  await db.ready();
  const query = async (sql, args = []) => (await db.client.query(sql, args)).rows;
  const [{ id: userId }] = await query("INSERT INTO users(username, roblox_id) VALUES('buyer', '555') RETURNING id");
  await query("INSERT INTO phone_links(user_id, phone_number) VALUES($1, '99112233')", [userId]);
  const dbHelpers = { ...realHelpers, getActiveSellerBot: (cb) => cb(null, { cookie: 'secret', roblox_id: '1', username: 'helperbot' }) };

  let games = {};      // universe id -> what Roblox says about it
  let entry = {};      // universe id -> what the bot is told
  let friend = 'friends';
  let made = 0;
  const RobloxAuth = {
    getUniverse: async (id) => { if (games[id] instanceof Error) throw games[id]; return games[id]; },
    createGamePass: async () => { made += 1; return { gamePassId: '700' }; },
    getGamePassProductInfo: async () => ({ priceInRobux: 429, isForSale: true })
  };
  RobloxGroup.getPlayability = async (id) => { if (entry[id] instanceof Error) throw entry[id]; return entry[id] ?? null; };
  let asked = 0;
  robuxSend.ensureFriendship = async (_, id) => {
    assert.equal(String(id), '555');
    asked += 1;
    if (friend instanceof Error) throw friend;
    return friend;
  };

  const shop = new GamePassController(dbHelpers, RobloxAuth);
  shop.passCheck = { tries: 1 };
  const call = async (handler, ids, body = {}) => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.body = data; return this; } };
    await shop[handler]({
      body, query: {}, session: { userId, robloxAccessToken: 't', robloxAccessTokenExpiresAt: Date.now() + 3600000, authorizedUniverseIds: ids }
    }, res);
    return res;
  };
  const check = (ids, body) => call('checkSetup', ids, body);
  const missing = (res) => res.body.problems.map((each) => each.id);

  const rated = { displayName: 'My Game', ageRating: 'AGE_RATING_16_PLUS' };
  const open = { status: 'Playable', playable: true };
  const shut = { status: 'PrivateGame', playable: false };

  // Nothing shared yet.
  friend = 'not_friends';
  let res = await check([]);
  assert.deepEqual(missing(res), ['friend', 'select']);
  assert.equal(res.body.ready, false);
  assert.deepEqual(res.body.bot, { username: 'helperbot', profileUrl: 'https://www.roblox.com/users/1/profile' });
  assert.doesNotMatch(JSON.stringify(res.body), /secret/);
  friend = 'friends';
  assert.deepEqual(missing(await check([])), ['select']);

  // A private game, step by step.
  games = { 42: { ...rated, visibility: 'PRIVATE' } };
  entry = { 42: shut };
  friend = 'not_friends';
  res = await check(['42']);
  assert.deepEqual(missing(res), ['friend', 'tester']);
  assert.match(res.body.problems[0].text, /helperbot.*Add Friend/);
  friend = 'friends';
  res = await check(['42']);
  assert.deepEqual(missing(res), ['tester']);
  assert.match(res.body.problems[0].text, /My Game.*Private.*Invite early testers.*helperbot/);
  friend = httpError(400, 'post');
  assert.deepEqual(missing(await check(['42'])), ['friend_failed', 'tester'], 'they asked, the bot could not accept');
  friend = httpError(500);
  assert.deepEqual(missing(await check(['42'])), ['tester'], 'unknown is not called unfriended');

  // The order endpoints refuse with the same words, before any pass is made.
  friend = 'friends';
  for (const handler of ['prepareGamePass', 'createGamePass']) {
    const blocked = await call(handler, ['42'], { robuxAmount: 300 });
    assert.equal(blocked.code, 409);
    assert.equal(blocked.body.reason, 'experience_not_ready');
    assert.deepEqual(missing(blocked), ['tester']);
    assert.match(blocked.body.error, /tester болоогүй/);
  }
  assert.equal(made, 0);

  // Invited: private, and good to go.
  entry = { 42: open };
  asked = 0;
  res = await check(['42']);
  assert.equal(res.body.ready, true);
  assert.equal(res.body.universeId, '42');
  assert.equal(asked, 0, 'nothing to ask when it is ready');
  assert.deepEqual((await call('prepareGamePass', ['42'], { robuxAmount: 300 })).body, { success: true });
  assert.equal(made, 1);

  // A public game needs neither friend nor tester.
  games = { 42: { ...rated, visibility: 'PUBLIC' } };
  friend = 'not_friends';
  assert.equal((await check(['42'])).body.ready, true);
  entry = {};
  assert.equal((await check(['42'])).body.ready, true, 'the pass itself is still checked before payment');
  for (const [status, words] of [['PurchaseRequired', /үнэгүй/], ['UnderReview', /шалгаж байна/], ['Other', /Other/]]) {
    entry = { 42: { status, playable: false } };
    res = await check(['42']);
    assert.deepEqual(missing(res), ['blocked']);
    assert.match(res.body.problems[0].text, words);
  }

  // Ratings.
  entry = { 42: open };
  for (const [ageRating, words] of [['AGE_RATING_13_PLUS', /13\+ ангилалтай/], ['AGE_RATING_ALL', /бүх насны/], ['', /ангилалгүй/]]) {
    games = { 42: { ...rated, ageRating, visibility: 'PRIVATE' } };
    res = await check(['42']);
    assert.deepEqual(missing(res), ['age']);
    assert.match(res.body.problems[0].text, words);
  }

  // The game or the permission is gone.
  for (const [status, id] of [[404, 'gone'], [403, 'gone'], [401, 'expired']]) {
    games = { 42: httpError(status) };
    assert.deepEqual(missing(await check(['42'])), [id]);
    assert.deepEqual(missing(await call('prepareGamePass', ['42'], { robuxAmount: 300 })), [id]);
  }

  // Roblox does not answer: never "ready", and never a made-up reason.
  games = { 42: httpError(500) };
  assert.equal((await check(['42'])).code, 502);
  games = { 42: { ...rated, visibility: 'PRIVATE' } };
  for (const silence of [null, httpError(503)]) {
    entry = { 42: silence };
    res = await check(['42']);
    assert.equal(res.code, 502);
    assert.match(res.body.error, /Roblox хариу өгсөнгүй/);
  }

  // Several games: the ready one, else the one with least to do.
  games = { 1: { ...rated, ageRating: '', visibility: 'PRIVATE' }, 2: { ...rated, visibility: 'PRIVATE' }, 3: httpError(500) };
  entry = { 1: shut, 2: shut };
  friend = 'friends';
  res = await check(['1', '2', '3']);
  assert.equal(res.body.universeId, '2');
  assert.deepEqual(missing(res), ['tester']);
  entry[2] = open;
  assert.equal((await check(['1', '2', '3'])).body.ready, true);
  assert.deepEqual(missing(await check(['1', '2'], { universeId: '1' })), ['age', 'tester'], 'the one they named');
  assert.equal((await check(['1'], { universeId: '999' })).code, 403, 'not a game they shared');

  console.log('Game setup check tests passed.');
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });

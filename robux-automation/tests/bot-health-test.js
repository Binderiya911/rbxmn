// GET /admin/bot: is the token alive, and what can the group still pay out?
const assert = require('node:assert/strict');
const RobloxGroup = require('../src/services/roblox-group');
const groupAdmin = require('../src/controllers/admin/group');

const refused = (status) => Object.assign(new Error('refused'), { response: { status } });

async function status({ bot = { cookie: 'test-cookie', username: 'bot', roblox_id: 1 }, group = '900', auth, funds }) {
  let fundsReads = 0;
  RobloxGroup.getAuthenticatedBotUser = async () => { if (auth) throw auth; return {}; };
  RobloxGroup.getGroupFunds = async () => {
    fundsReads += 1;
    if (funds instanceof Error) throw funds;
    return funds;
  };
  let body;
  await groupAdmin.getBotStatus.call({
    dbHelpers: {
      getActiveSellerBot: (cb) => cb(null, bot),
      getSetting: (key, cb) => cb(null, group ? { value: group } : null)
    }
  }, {}, { status() { return this; }, json(value) { body = value; } });
  assert.doesNotMatch(JSON.stringify(body), /test-cookie/, 'the token never leaves the server');
  return { ...body, fundsReads };
}

(async () => {
  let s = await status({ funds: 1234 });
  assert.equal(s.sessionValid, true); assert.equal(s.groupRobux, 1234); assert.equal(s.groupRobuxError, null);
  s = await status({ funds: 0 });
  assert.equal(s.groupRobux, 0, 'an empty group is a balance, not an unknown');

  s = await status({ auth: refused(401), funds: 5 });
  assert.equal(s.sessionValid, false); assert.equal(s.groupRobux, null); assert.equal(s.fundsReads, 0);

  s = await status({ auth: refused(503), funds: refused(503) });
  assert.equal(s.sessionValid, null, 'Roblox being down is not an expired token');
  assert.equal(s.groupRobuxError, 'unavailable');

  assert.equal((await status({ funds: refused(403) })).groupRobuxError, 'denied');
  assert.equal((await status({ group: '', funds: 5 })).fundsReads, 0);
  s = await status({ bot: null, funds: 5 });
  assert.equal(s.connected, false); assert.equal(s.fundsReads, 0);
  console.log('Bot health tests passed.');
})().catch((error) => { console.error(error); process.exit(1); });

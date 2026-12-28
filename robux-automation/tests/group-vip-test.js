// VIP status: Roblox's own payout answer and the audit log's join dates,
// combined with our day count. Roblox is stubbed; nothing here may POST.
process.env.DATABASE_URL = '';
const assert = require('node:assert/strict');
const axios = require('axios');
const RobloxGroup = require('../src/services/roblox-group');
const { checkVip } = require('../src/services/group-vip');

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const GROUP = '900';
let nextId = 1000;

// One buyer, one membership row, and whatever Roblox would say about them.
function setup({ row, payout, audit = null, member = true }) {
  const user = { id: nextId, roblox_id: String(nextId += 1) };
  let stored = row ? { user_id: user.id, ...row } : null;
  const db = {
    getSetting: (key, cb) => cb(null, { value: key === 'group_membership_days' ? '14' : GROUP }),
    getActiveSellerBot: (cb) => cb(null, { cookie: 'test-cookie' }),
    getGroupMembership: (u, g, cb) => cb(null, stored),
    recordGroupMembership: (u, r, g, joined_at, source, cb) => {
      stored = stored || { user_id: u, joined_at, source };
      cb(null, {});
    },
    correctObservedJoinDate: (u, g, joined_at, source, cb) => {
      const change = stored.source === 'observed' && new Date(stored.joined_at) > new Date(joined_at);
      if (change) stored = { ...stored, joined_at, source };
      cb(null, { changes: change ? 1 : 0 });
    },
    touchGroupMembership: (u, g, cb) => cb(null, {}),
    deleteGroupMembership: (u, g, cb) => { stored = null; cb(null, {}); }
  };
  RobloxGroup.isGroupMember = async () => member;
  RobloxGroup.getPayoutEligibility = async () => payout;
  RobloxGroup.getAuditLogJoinDate = async () => audit;
  return { run: () => checkVip(db, user, GROUP), stored: () => stored };
}

(async () => {
  const real = {
    payout: RobloxGroup.getPayoutEligibility,
    audit: RobloxGroup.getAuditLogJoinDate
  };
  axios.post = async () => { throw new Error('the VIP check must never POST'); };
  delete process.env.ROBLOX_OPEN_CLOUD_API_KEY;

  // --- the two Roblox reads ---
  const calls = [];
  let answer;
  axios.get = async (url, options) => { calls.push({ url, params: options.params }); return { data: answer(options.params) }; };

  answer = () => ({ usersGroupPayoutEligibility: { 5: 'PayoutRestricted' } });
  assert.equal(await real.payout.call(RobloxGroup, GROUP, '5', 'c'), 'PayoutRestricted');
  assert.match(calls[0].url, /\/groups\/900\/users-payout-eligibility$/);
  assert.deepEqual(calls[0].params, { userIds: '5' });
  answer = () => ({ usersGroupPayoutEligibility: { 5: 'Undefined' } });
  assert.equal(await real.payout.call(RobloxGroup, GROUP, '5', 'c'), null, 'an unclear answer is unknown');

  answer = (p) => (p.actionType === 'JoinGroup'
    ? { data: [{ actor: { user: { userId: 5 } }, created: '2025-01-01T00:00:00Z' }] }
    : { data: [{ actor: { user: { userId: 1 } }, description: { TargetId: 5 }, created: '2025-03-01T00:00:00Z' }] });
  assert.equal(await real.audit.call(RobloxGroup, GROUP, '5', 'c'), '2025-03-01T00:00:00.000Z', 'the latest join wins');
  answer = () => ({ data: [{ actor: { user: { userId: 6 } }, description: { TargetId: 7 }, created: '2025-01-01T00:00:00Z' }] });
  assert.equal(await real.audit.call(RobloxGroup, GROUP, '5', 'c'), null, "someone else's join is not theirs");
  axios.get = async () => { throw Object.assign(new Error('no'), { response: { status: 403 } }); };
  assert.equal(await real.payout.call(RobloxGroup, GROUP, '5', 'c'), null);
  assert.equal(await real.audit.call(RobloxGroup, GROUP, '5', 'c'), null);

  // --- status ---
  const old = { joined_at: ago(30), source: 'accepted' };
  let t = setup({ row: old, payout: 'Eligible' });
  let vip = await t.run();
  assert.equal(vip.status, 'ready'); assert.equal(vip.eligible, true);

  vip = await setup({ row: old, payout: null }).run();
  assert.equal(vip.status, 'ready', 'no answer from Roblox falls back to the day count');

  vip = await setup({ row: old, payout: 'PayoutRestricted' }).run();
  assert.equal(vip.status, 'ineligible'); assert.equal(vip.eligible, false); assert.equal(vip.unlocksAt, null);

  vip = await setup({ row: old, payout: 'NotInGroup' }).run();
  assert.equal(vip.status, 'unknown'); assert.equal(vip.eligible, false);

  vip = await setup({ row: null, payout: 'NotInGroup', member: false }).run();
  assert.equal(vip.status, 'not_member');

  // New to the group: a date, taken from the audit log.
  t = setup({ row: null, payout: 'PayoutRestricted', audit: ago(4) });
  vip = await t.run();
  assert.equal(vip.status, 'waiting'); assert.equal(vip.estimated, false); assert.equal(vip.daysRemaining, 10);
  assert.equal(t.stored().source, 'audit_log');
  assert.ok(Math.abs(new Date(vip.unlocksAt) - (Date.now() + 10 * DAY)) < 60000);

  vip = await setup({ row: null, payout: 'PayoutRestricted' }).run();
  assert.equal(vip.status, 'waiting'); assert.equal(vip.estimated, true, 'a guessed date is flagged');

  // A guess gives way to Roblox saying the wait is over.
  t = setup({ row: { joined_at: ago(2), source: 'observed' }, payout: 'Eligible' });
  vip = await t.run();
  assert.equal(vip.status, 'ready'); assert.equal(t.stored().source, 'payout_check');

  // Roblox's yes beats our day count, whatever the date came from.
  vip = await setup({ row: { joined_at: ago(3), source: 'audit_log' }, payout: 'Eligible' }).run();
  assert.equal(vip.status, 'ready'); assert.equal(vip.eligible, true); assert.equal(vip.daysRemaining, 0);

  // Left and rejoined unnoticed: a wait with an end, not "ineligible".
  t = setup({ row: old, payout: 'PayoutRestricted', audit: ago(3) });
  vip = await t.run();
  assert.equal(vip.status, 'waiting'); assert.equal(vip.daysRemaining, 11);

  // --- wording ---
  const { vipView } = await import('../public/js/common/vip.js');
  const base = { requiredDays: 14, eligible: false, unlocksAt: null };
  assert.equal(vipView({ ...base, status: 'ready', eligible: true }).tone, 'open');
  assert.equal(vipView({ ...base, status: 'ineligible' }).tone, 'blocked');
  assert.match(vipView({ ...base, status: 'waiting', unlocksAt: '2027-01-31T18:00:00Z' }).title, /2027\.02\.01/, 'Ulaanbaatar date');
  for (const status of ['waiting', 'ready', 'unknown', 'not_member']) {
    const view = vipView({ ...base, status });
    assert.equal(view.tone, 'wait'); assert.doesNotMatch(view.title + view.text, /undefined|NaN|null/);
  }
  console.log('VIP status tests passed.');
})().catch((error) => { console.error(error); process.exit(1); });

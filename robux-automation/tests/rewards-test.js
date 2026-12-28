const assert = require('node:assert/strict');
delete process.env.DATABASE_URL;
delete process.env.PGLITE_PATH;
delete process.env.REWARDS_ROBUX_ENABLED;
process.env.ARCADE_GAMES_ENABLED = '1';
require('./session-fixture');
process.env.NODE_ENV = 'test';
const { db, applySchema } = require('../src/models/db');
const rewards = require('../src/services/rewards');
const app = require('../src/app');

async function main() {
  applySchema(db);
  await db.ready();
  const { games, round, verify } = await import('../src/services/arcade.mjs');
  assert.equal(new Set(games.map((g) => g.id)).size, 4);
  for (const game of games) {
    const { state, tick } = round(game.id, 247);
    assert.deepEqual(state, round(game.id, 247).state);
    while (!state.lost && !state.won) tick();
    assert.equal(state.lost, true);
    assert.equal(verify(game, 247, [[1, 0, 0, 0]], game.seconds * 1000), false);
    assert.equal(verify(game, 247, [[1, 32, 0, 0]], 10000), false);
    assert.equal(verify(game, 247, [], 10000), false);
    assert.equal(verify(game, 247, [9999], 10000), false);
  }

  // Fixed-seed input regressions. The same inputs cannot pay out early.
  const traces = {
    duel: [
      [1, 2],
      [19, 18],
      [45, 10],
      [69, 18],
      [99, 10],
      [145, 2],
      [157, 18],
      [180, 10],
      [204, 18],
      [226, 2],
      [248, 18],
      [263, 10]
    ].map(([t, mask]) => [t, mask, 0, 0]),
    blaster: [
      [1, 0, 111],
      [7, -3138, 113],
      [13, 833, 95],
      [19, 1013, 96],
      [25, 2878, 101],
      [62, -860, 118],
      [68, -1266, 96],
      [74, 1515, 96],
      [117, 117, 109],
      [177, 3199, 104],
      [237, -1286, 119],
      [243, -1550, 118],
      [249, 651, 95],
      [292, -330, 125],
      [352, 2136, 125],
      [412, -2320, 106],
      [418, -2477, 108],
      [424, -2572, 111],
      [430, -2598, 113],
      [436, -2552, 116],
      [475, -1228, 135]
    ]
      .flatMap(([t, x, y]) => [
        [t, 8, x, y],
        [t + 1, 0, 0, 0]
      ])
      .slice(0, -1)
  };
  for (const [id, trace] of Object.entries(traces)) {
    const game = games.find((g) => g.id === id);
    assert.equal(verify(game, 247, trace, 20000), true);
    assert.equal(verify(game, 247, trace, 500), false);
  }
  const raceGame = games.find((g) => g.id === 'rally');
  function drive(seed, kit = 0, model) {
    const { state, tick } = round('rally', seed, kit, false, model);
    const trace = [];
    while (!state.won && !state.lost) {
      const me = state.cars[0],
        correction = me.x + me.vx * 0.23;
      const mask = 20 | (correction > 1 ? 1 : correction < -1 ? 2 : 0);
      if (trace.at(-1)?.[1] !== mask) trace.push([state.frame + 1, mask, 0, 0]);
      tick(mask);
    }
    return trace;
  }
  const driving = drive(1);
  assert.equal(verify(raceGame, 1, driving, 80000), true);
  assert.equal(verify(raceGame, 1, driving, 5000), false);
  assert.equal(verify(raceGame, 3, drive(3), 80000), false);
  assert.equal(verify(raceGame, 247, [[1, 4, 0, 0]], 120000), false);
  for (const easy of [true, false]) {
    const { state, tick } = round('rally', 1, 0, easy);
    while (!state.lost && !state.won) tick(20);
    assert.equal(state.lost, true, 'holding nitro without steering must lose');
  }
  const stock = round('rally', 1),
    modified = round('rally', 1, 4);
  for (let i = 0; i < 60; i++) {
    stock.tick(20);
    modified.tick(20);
  }
  assert.equal(stock.state.cars[0].boost, 0);
  assert.ok(modified.state.cars[0].boost > 0);
  const sliding = round('rally', 1);
  for (let i = 0; i < 65; i++) sliding.tick(4);
  const driver = sliding.state.cars[0],
    nitro = driver.nitro;
  for (let i = 0; i < 6; i++) sliding.tick(4 | 8 | 2);
  assert.ok(driver.drift && driver.nitro > nitro + 2);
  console.log('  ✓ shooter, fighting and racing replay fixtures, drift and turbo');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    let cookie = '';
    const http = (path, body) =>
      fetch('http://127.0.0.1:' + server.address().port + path, {
        redirect: 'manual',
        headers: { cookie, 'user-agent': 'Mozilla/5.0 Test Browser', 'content-type': 'application/json' },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {})
      });
    assert.equal((await http('/rewards/claim', {})).status, 401);
    assert.equal((await (await http('/rewards')).json()).player, null);
    const login = await http('/test-session');
    cookie = login.headers.get('set-cookie').split(';')[0];
    const uid = (await db.client.query('SELECT id FROM users')).rows[0].id;
    const balance = async () => (await rewards.profile(uid)).player.balance;
    assert.equal((await http('/rewards/manage')).status, 401);
    assert.equal((await http('/rewards/manage/vendor', { id: uid, status: 'approved' })).status, 401);
    assert.equal((await http('/rewards/vendor/cards')).status, 403);
    assert.equal((await http('/rewards/apply', {})).status, 200);
    assert.equal((await http('/rewards/vendor/cards')).status, 403);
    await rewards.vendor(uid, 'approved', 1);
    assert.equal((await http('/rewards/vendor/cards')).status, 200);
    await rewards.vendor(uid, 'blocked', 1);
    assert.equal((await http('/rewards/vendor/cards')).status, 403);
    assert.equal((await http('/rewards/apply', {})).status, 409);
    console.log('  ✓ vendor approval and revocation are enforced on existing sessions');

    const claims = await Promise.all([http('/rewards/claim', { amount: 999 }), http('/rewards/claim', {})]);
    assert.deepEqual(claims.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await balance(), 10);
    await db.client.query("UPDATE reward_entries SET day=day-1 WHERE reason='login'");
    await rewards.claim(uid);
    assert.equal(await balance(), 25);
    await assert.rejects(rewards.equip(uid, 'mint'), { rewardStatus: 409 });
    assert.equal((await http('/rewards/theme', { item: 'constructor' })).status, 400);

    const game = games.find((g) => g.id === 'factory');
    const solution = (seed) => {
      const { state, tick } = round('factory', seed);
      const inputs = [];
      while (!state.won && !state.lost) {
        const mask = state.frame % 8 === 0 ? 31 : 0;
        if (inputs.at(-1)?.[1] !== mask) inputs.push([state.frame + 1, mask, 0, 0]);
        tick(mask);
      }
      assert.ok(state.won);
      return inputs;
    };
    const first = await rewards.start(uid, 'factory');
    const moves = solution(first.seed);
    assert.equal(verify(game, first.seed, moves, 0), false);
    assert.equal(verify(game, first.seed, moves, 160000), false);
    assert.equal(verify(game, first.seed, moves, 60000), true);
    assert.equal(verify(game, first.seed, [...moves, 0], 60000), false);
    await assert.rejects(rewards.finish(uid, { token: first.token, moves: [1], score: 5000 }), {
      rewardStatus: 409
    });
    const second = await rewards.start(uid, 'factory');
    await db.client.query("UPDATE reward_rounds SET started=now()-interval '60 seconds'");
    await assert.rejects(rewards.finish(uid, { token: first.token, moves }), { rewardStatus: 409 });
    const submit = () => rewards.finish(uid, { token: second.token, moves: solution(second.seed) });
    const results = await Promise.allSettled([submit(), submit()]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await balance(), 40);
    await assert.rejects(rewards.start(uid, 'factory'), { rewardStatus: 409 });
    await Promise.all([rewards.equip(uid, 'violet'), rewards.equip(uid, 'violet')]);
    await rewards.equip(uid, 'blue');
    await rewards.equip(uid, 'violet');
    assert.equal(await balance(), 15);
    console.log('  ✓ daily rollover, duplicate claims, timed move replay and one-time theme charges');

    assert.equal((await http('/rewards/redeem', { item: 'small' })).status, 403);
    process.env.REWARDS_ROBUX_ENABLED = '1';
    await assert.rejects(rewards.redeem(uid, 'small'), { rewardStatus: 403 });
    await db.client.query("INSERT INTO phone_links(user_id,phone_number) VALUES ($1,'12345678')", [uid]);
    await assert.rejects(rewards.redeem(uid, 'small'), { rewardStatus: 409 });
    assert.equal((await rewards.queue(1)).requests.length, 0);
    await db.client.query('UPDATE reward_wallets SET balance=5000');
    await db.client.query(
      "INSERT INTO reward_entries(user_id,reason,item,day,delta) VALUES ($1,'fixture','test',current_date,4985)",
      [uid]
    );
    const purchases = await Promise.allSettled([rewards.redeem(uid, 'small'), rewards.redeem(uid, 'small')]);
    assert.equal(purchases.filter((p) => p.status === 'fulfilled').length, 1);
    const [{ id }] = (await rewards.queue(1)).requests;
    assert.equal(await balance(), 4000);
    await rewards.resolve(id, 'processing', null, 1);
    await assert.rejects(rewards.resolve(id, 'processing', null, 2), { rewardStatus: 409 });
    await assert.rejects(rewards.resolve(id, 'delivered', 'test-1', 2), { rewardStatus: 409 });
    await rewards.resolve(id, 'refunded', null, 1);
    await assert.rejects(rewards.resolve(id, 'refunded', null, 1), { rewardStatus: 409 });
    assert.equal(await balance(), 5000);
    const other = await rewards.redeem(uid, 'medium');
    await rewards.resolve(other.id, 'processing', null, 2);
    await assert.rejects(rewards.resolve(other.id, 'delivered', '', 2), { rewardStatus: 400 });
    await rewards.resolve(other.id, 'delivered', 'test-2', 2);
    await assert.rejects(rewards.resolve(other.id, 'refunded', null, 2), { rewardStatus: 409 });
    const ledger = await db.client.query('SELECT SUM(delta) AS total FROM reward_entries WHERE user_id=$1', [
      uid
    ]);
    assert.equal(Number(ledger.rows[0].total), 2500);
    assert.equal(await balance(), 2500);
    const { randomUUID } = require('node:crypto');
    const player = async () => (await rewards.profile(uid)).player;
    assert.equal((await player()).tickets, 1);
    const { slots } = (await rewards.profile(uid)).wheel;
    assert.equal(slots.length, 50);
    assert.equal(new Set(slots.map((s) => s.kind + ':' + s.amount)).size, 50);
    assert.ok(slots.every(s => s.kind === 'points'));
    const nonce = randomUUID();
    const draw = require('node:test').mock.method(require('node:crypto'), 'randomInt', (max) => max - 1);
    const resp = await Promise.all([
      http('/rewards/spin', { nonce }),
      http('/rewards/spin', { nonce })
    ]).finally(() => draw.mock.restore());
    const [a, b] = await Promise.all(resp.map((x) => x.json()));
    assert.ok(a.success);
    assert.deepEqual(a, b);
    assert.equal(a.slot, 49);
    assert.equal(a.amount, slots[49].amount);
    assert.equal((await player()).tickets, 0);
    assert.equal((await player()).spins.length, 1);
    assert.equal(await balance(), 2500 + (a.kind === 'points' ? a.amount : 0));
    assert.equal((await http('/rewards/spin', { nonce: randomUUID() })).status, 409);
    assert.equal((await http('/rewards/spin', { nonce: 'fake' })).status, 400);
    const shift = async (days = 1) =>
      db.client.query("UPDATE reward_entries SET day=day-$1::int WHERE reason='login'", [days]);
    for (let day = 3; day <= 7; day++) {
      await shift();
      const claim = await rewards.claim(uid);
      assert.equal(claim.day, day);
    }
    assert.equal((await player()).tickets, 4);
    const last = await player();
    assert.equal(last.calendar.weekEndsAt, last.calendar.nextAt);
    assert.equal(last.calendar.completed, 0);
    assert.deepEqual(
      last.coupons.map((c) => c.percent),
      [40, 20]
    );
    const [large, small] = last.coupons;
    await rewards.equip(uid, 'violet', small.id);
    assert.equal((await player()).coupons.length, 2);
    const before = await balance();
    const uses = await Promise.all(
      ['mint', 'sunset'].map((item) => http('/rewards/theme', { item, couponId: large.id }))
    );
    assert.deepEqual(uses.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await balance(), before - (uses[0].ok ? 24 : 36));
    assert.deepEqual((await player()).coupons, [small]);
    await shift();
    const fresh = (await player()).calendar;
    assert.equal(fresh.day, 1);
    assert.equal(fresh.claimed, false);
    assert.equal(fresh.completed, 1);
    assert.equal(fresh.weekEndsAt - fresh.nextAt, 6 * 86400000);
    assert.equal((await rewards.claim(uid)).points, 15);
    await shift(2);
    assert.equal((await player()).calendar.weekEndsAt - fresh.nextAt, 4 * 86400000);
    assert.equal((await rewards.claim(uid)).day, 2);
    await shift(5);
    assert.equal((await rewards.claim(uid)).day, 1);
    assert.equal((await player()).calendar.completed, 1);
    assert.equal((await player()).tickets, 6);
    const prior = await balance();
    await assert.rejects(rewards.part(uid, 'Turbo', 'equip'), { rewardStatus: 409 });
    assert.equal((await http('/rewards/parts', { item: 'unknown', action: 'buy' })).status, 400);
    const buy = () => http('/rewards/parts', { item: 'Turbo', action: 'buy', price: 1 });
    await Promise.all([buy(), buy()]);
    assert.equal(await balance(), prior - 40);
    assert.equal((await player()).coast.kit, 4);
    for (let i = 0; i < 2; i++) {
      const start = await rewards.start(uid, 'rally');
      assert.equal(start.kit, 4);
      await rewards.part(uid, 'Turbo', 'remove');
      await db.client.query(
        "UPDATE reward_rounds SET seed=3, started=now()-interval '80 seconds' WHERE user_id=$1",
        [uid]
      );
      const payload = { token: start.token, moves: drive(3, 4) };
      const won = await rewards.finish(uid, payload);
      assert.equal(won.prize, i ? 0 : 15);
      await assert.rejects(rewards.finish(uid, payload), { rewardStatus: 409 });
      await rewards.part(uid, 'Turbo', 'equip');
    }
    assert.equal((await player()).coast.rating, 1030);
    await rewards.start(uid, 'rally');
    assert.equal((await player()).coast.rating, 1025);
    assert.equal(await balance(), prior - 25);
    console.log('  ✓ race kit ownership, duplicate buys, frozen parts, ranking and daily win cap');
    const { FLEET, setup } = await import('../src/services/coast-fleet.mjs');
    assert.equal(FLEET.length, 8);
    assert.equal(new Set(FLEET.flatMap((v) => v.parts.map((p) => p.id))).size, 32);
    for (const car of FLEET) {
      assert.ok(setup(car.id, 15).dirt >= car.dirt);
      const trial = round('rally', 1, 0, false, car.id);
      assert.equal(new Set(trial.state.cars.map((c) => c.model)).size, 4);
      while (!trial.state.lost && !trial.state.won) trial.tick(20);
      assert.equal(trial.state.won, false);
      const win = [1, 2, 3].some((seed) => verify(raceGame, seed, drive(seed, 0, car.id), 90000, 0, car.id));
      assert.ok(win, car.name + ' must be winnable stock');
    }
    const walletBefore = await balance();
    await assert.rejects(rewards.vehicle(uid, 'fake', 'buy'), { rewardStatus: 400 });
    await assert.rejects(rewards.vehicle(uid, 'lynx', 'equip'), { rewardStatus: 409 });
    await assert.rejects(rewards.part(uid, 'lynx/Turbo', 'buy'), { rewardStatus: 409 });
    const purchase = () => http('/rewards/vehicles', { item: 'lynx', action: 'buy', price: 1 });
    const bought = await Promise.all([purchase(), purchase()]);
    assert.equal(bought[0].status, 200);
    assert.equal(await balance(), walletBefore - 30);
    assert.deepEqual((await player()).coast.vehicles, ['kestrel', 'lynx']);
    assert.equal((await player()).coast.kit, 0);
    await rewards.part(uid, 'lynx/Turbo', 'buy');
    await assert.rejects(rewards.start(uid, 'rally', { vehicle: 'kestrel', kit: 4 }), { rewardStatus: 409 });
    const run = await rewards.start(uid, 'rally', { vehicle: 'lynx', kit: 4 });
    assert.equal(run.vehicle, 'lynx');
    await rewards.part(uid, 'lynx/Turbo', 'remove');
    await rewards.vehicle(uid, 'kestrel', 'equip');
    assert.equal((await player()).coast.kit, 4);
    await db.client.query(
      "UPDATE reward_rounds SET seed=1, started=now()-interval '88 seconds' WHERE user_id=$1",
      [uid]
    );
    assert.equal((await rewards.finish(uid, { token: run.token, moves: drive(1, 4, 'lynx') })).prize, 0);
    await rewards.vehicle(uid, 'lynx', 'equip');
    assert.equal((await player()).coast.kit, 0);
    assert.equal(await balance(), walletBefore - 60);
    console.log('  ✓ fleet ownership, purchases, saved modifications and server replays');
    assert.ok((await rewards.profile()).wheel.slots.every((s) => s.kind === 'points'));
    process.env.REWARDS_WHEEL_ROBUX_ENABLED = '1';
    const rng = require('node:crypto');
    const slot = require('node:test').mock.method(rng, 'randomInt', () => 0);
    try {
      const win = await rewards.spin(uid, randomUUID());
      assert.equal(win.kind, 'robux');
      assert.equal((await player()).tickets, 5);
      const points = await balance();
      await rewards.resolve(win.request_id, 'processing', null, 2);
      await rewards.resolve(win.request_id, 'refunded', null, 2);
      assert.equal((await player()).tickets, 6);
      assert.equal(await balance(), points);
    } finally {
      slot.mock.restore();
    }
    console.log('  ✓ weekly rollover, missed days, ticket accounting, spin retries and refunds');
    console.log('  ✓ redemption lock, wallet rollback, admin assignment, single refund and reconciliation');
  } finally {
    server.close();
  }
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());

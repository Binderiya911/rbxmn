const { randomInt, randomUUID } = require('node:crypto');
const { db, driver } = require('../models/db');
const coast = import('./coast.mjs');
const rules = import('./arcade.mjs');
const baseWeek = [
  { points: 10, tickets: 1 },
  { points: 15, tickets: 0 },
  { points: 20, tickets: 1 },
  { points: 25, tickets: 0, coupon: 20 },
  { points: 30, tickets: 1 },
  { points: 40, tickets: 0 },
  { points: 50, tickets: 2, coupon: 40 }
];

function wheel() {
  const live = redemptionEnabled() && process.env.REWARDS_WHEEL_ROBUX_ENABLED === '1';
  // One equally likely slot per sector. No paid ticket issuance path.
  const slots = [
    100, 5, 24, 43, 13, 32, 60, 21, 40, 10, 29, 48, 18, 37, 7, 26, 45, 15, 34, 80, 23, 42, 12, 31, 55, 20, 39,
    9, 28, 47, 17, 36, 6, 25, 44, 14, 33, 70, 22, 41, 11, 30, 50, 19, 38, 8, 27, 46, 16, 35
  ].map((amount) => ({ kind: 'points', amount }));
  if (live) slots[0] = { kind: 'robux', amount: 10 };
  return { live, slots };
}
const prize = 15;
const themes = { blue: 0, violet: 25, mint: 40, sunset: 60 };
const packs = { small: 10, medium: 25, large: 50 };
const redemptionEnabled = () => process.env.REWARDS_ROBUX_ENABLED === '1';
const daySql = "(now() AT TIME ZONE 'Asia/Ulaanbaatar')::date";

function reject(status, message) {
  throw Object.assign(new Error(message), { rewardStatus: status });
}

async function transaction(work) {
  await db.ready();
  if (driver === 'pglite') return db.client.transaction(work);
  const client = await db.client.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function rows(tx, sql, ...values) {
  return (await tx.query(sql, values)).rows;
}

// Always lock the wallet first. Even a refund races with checkout, and
// the balance, its ledger entry and the purchase must be committed together.
function wallet(uid, work) {
  return transaction(async (tx) => {
    await tx.query('INSERT INTO reward_wallets(user_id) VALUES ($1) ON CONFLICT DO NOTHING', [uid]);
    const [account] = await rows(
      tx,
      `SELECT w.*, u.username,
      EXISTS(SELECT 1 FROM phone_links WHERE user_id=w.user_id) AS linked
      FROM reward_wallets w JOIN users u ON w.user_id=u.id WHERE w.user_id=$1 FOR UPDATE OF w`,
      uid
    );
    const query = (sql, ...args) => rows(tx, sql, uid, ...args);
    async function post(reason, item, delta) {
      if (account.balance + delta < 0) reject(409, 'Оноо хүрэлцэхгүй байна.');
      const [entry] = await query(
        `INSERT INTO reward_entries(user_id,reason,item,delta,day)
        VALUES ($1,$2,$3,$4,${daySql}) ON CONFLICT DO NOTHING RETURNING id`,
        reason,
        item,
        delta
      );
      if (!entry) reject(409, 'Энэ шагналыг аль хэдийн авсан байна.');
      await query('UPDATE reward_wallets SET balance=balance+$2 WHERE user_id=$1', delta);
      account.balance += delta;
      return entry.id;
    }
    return work(query, account, post);
  });
}

const DAY = 86400000;
function week(completed) {
  const tier = Math.min(completed, 8);
  return baseWeek.map((gift, i) => ({
    ...gift,
    points: gift.points + tier * 5,
    tickets: gift.tickets + (i === 6 ? Math.floor(tier / 2) : 0)
  }));
}

function catalog(calendar) {
  return {
    schedule: week(calendar?.completed || 0),
    wheel: wheel(),
    prize,
    themes,
    enabled: redemptionEnabled(),
    packs: Object.entries(packs).map(([id, robux]) => ({ id, robux, cost: robux * 100 }))
  };
}

// Each account's first claim anchors consecutive seven-day windows. A missed
// date cannot be made up and never moves the end of a window.
async function calendar(query) {
  const [state] = await query(`WITH logins AS (
      SELECT day, streak_day FROM reward_entries WHERE user_id=$1 AND reason='login' AND item='daily'
    ), window_start AS (
      SELECT ${daySql} - (coalesce(${daySql}-min(day),0) % 7) AS start FROM logins
    )
    SELECT (${daySql}-start) AS elapsed,
      (SELECT count(*) FROM logins WHERE day>=start)::int AS collected,
      (SELECT count(*) FROM logins WHERE streak_day=7 AND day<start)::int AS completed,
      EXISTS(SELECT 1 FROM logins WHERE day=${daySql}) AS claimed,
      extract(epoch FROM now()) * 1000 AS ms,
      extract(epoch FROM ((${daySql}+1)::timestamp AT TIME ZONE 'Asia/Ulaanbaatar')) * 1000 AS midnight
    FROM window_start`);
  const { elapsed, collected, completed, claimed } = state;
  return {
    day: collected + (claimed ? 0 : 1),
    claimed,
    completed,
    serverNow: Number(state.ms),
    nextAt: Number(state.midnight),
    weekEndsAt: Number(state.midnight) + (6 - elapsed) * DAY
  };
}

async function profile(uid) {
  if (!uid) {
    const serverNow = Date.now();
    const nextAt = serverNow + DAY - ((serverNow + 8 * 3600000) % DAY);
    return {
      ...catalog(),
      calendar: { day: 1, claimed: false, completed: 0, serverNow, nextAt, weekEndsAt: nextAt + 6 * DAY },
      player: null
    };
  }
  return wallet(
    uid,
    async (
      query,
      {
        username,
        balance,
        theme,
        vendor,
        linked,
        tickets,
        coast_rating,
        coast_kit,
        coast_vehicle,
        coast_kits
      }
    ) => {
      const earned = await query(`SELECT item FROM reward_entries WHERE user_id=$1 AND day=${daySql}
      AND reason IN ('login','game')`);
      const owned = await query("SELECT item FROM reward_entries WHERE user_id=$1 AND reason='theme'");
      const history = await query(
        'SELECT reason,item,delta,coupon_percent,tickets_awarded,streak_day,created_at FROM reward_entries WHERE user_id=$1 ORDER BY id DESC LIMIT 30'
      );
      const requests = await query(
        'SELECT id,cost,source,robux,status,created_at FROM reward_requests WHERE user_id=$1 ORDER BY id DESC LIMIT 20'
      );
      const current = await calendar(query);
      const coupons = await query(
        'SELECT id::text AS id,coupon_percent AS percent FROM reward_entries WHERE user_id=$1 AND coupon_percent>0 AND NOT coupon_used ORDER BY coupon_percent DESC,id'
      );
      return {
        ...catalog(current),
        player: {
          username,
          coast: {
            rating: coast_rating,
            kit: coast_kit,
            vehicle: coast_vehicle,
            kits: { ...coast_kits, [coast_vehicle]: coast_kit },
            vehicles: [
              (await coast).STARTER,
              ...(await query("SELECT item FROM reward_entries WHERE user_id=$1 AND reason='vehicle'")).map(
                (p) => p.item
              )
            ],
            owned: (await query("SELECT item FROM reward_entries WHERE user_id=$1 AND reason='part'")).map(
              (p) => p.item
            )
          },
          tickets,
          calendar: current,
          coupons,
          spins: await query(
            'SELECT id,slot,kind,amount,request_id,created_at FROM reward_spins WHERE user_id=$1 ORDER BY id DESC LIMIT 10'
          ),
          balance,
          theme,
          vendor,
          linked,
          history,
          requests,
          owned: ['blue', ...owned.map((x) => x.item)],
          earned: earned.map((x) => x.item)
        }
      };
    }
  );
}

const claim = (uid) =>
  wallet(uid, async (query, account, post) => {
    const { day, claimed, completed } = await calendar(query);
    if (claimed) reject(409, 'Өнөөдрийн бэлгээ авсан байна.');
    const { points, tickets, coupon = 0 } = week(completed)[day - 1];
    const entry = await post('login', 'daily', points);
    await query(
      'UPDATE reward_entries SET streak_day=$2, tickets_awarded=$3, coupon_percent=$4 WHERE user_id=$1 AND id=$5',
      day,
      tickets,
      coupon,
      entry
    );
    await query('UPDATE reward_wallets SET tickets=tickets+$2 WHERE user_id=$1', tickets);
    return { day, points, tickets, coupon, balance: account.balance };
  });

function spin(uid, nonce) {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(nonce))
    reject(400, 'Хүсэлт буруу байна.');
  return wallet(uid, async (query, account, post) => {
    // Repeated delivery of an HTTP request must return the original result.
    const [previous] = await query(
      'SELECT slot,kind,amount,request_id FROM reward_spins WHERE user_id=$1 AND nonce=$2',
      nonce
    );
    if (previous) return previous;
    if (!account.tickets) reject(409, 'Эргүүлэх тасалбар дууссан байна.');
    const { slots, live } = wheel();
    if (live) {
      if (!account.linked) reject(403, 'Эхлээд утсаа холбоно уу.');
      const [open] = await query(
        "SELECT id FROM reward_requests WHERE user_id=$1 AND status IN ('pending','processing')"
      );
      if (open) reject(409, 'Өмнөх Robux хүсэлтийг шийдвэрлэсний дараа эргүүлээрэй.');
    }
    const slot = require('node:crypto').randomInt(slots.length);
    const { kind, amount } = slots[slot];
    let requestId = null;
    if (kind === 'robux') {
      const [order] = await query(
        "INSERT INTO reward_requests(user_id,cost,robux,source) VALUES ($1,1,$2,'wheel') RETURNING id",
        amount
      );
      requestId = order.id;
    }
    const [result] = await query(
      `INSERT INTO reward_spins(user_id,nonce,slot,kind,amount,request_id)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,slot,kind,amount,request_id`,
      nonce,
      slot,
      kind,
      amount,
      requestId
    );
    await query('UPDATE reward_wallets SET tickets=tickets-1 WHERE user_id=$1');
    if (kind === 'points') await post('spin', String(result.id), amount);
    return { slot, kind, amount, request_id: requestId };
  });
}

async function vehicle(uid, id, action) {
  const { vehicle: lookup, STARTER } = await coast;
  const model = lookup(id);
  if (!model || !['buy', 'equip'].includes(action)) reject(400, 'Машины хүсэлт буруу байна.');
  return wallet(uid, async (query, account, post) => {
    const owned =
      id === STARTER ||
      (await query("SELECT id FROM reward_entries WHERE user_id=$1 AND reason='vehicle' AND item=$2", id))
        .length > 0;
    if (!owned && action !== 'buy') reject(409, 'Машинаа эхлээд худалдаж авна уу.');
    if (!owned) await post('vehicle', id, -model.price);
    // The current slot is also the migration path for pre-fleet starter upgrades.
    const kits = { ...account.coast_kits, [account.coast_vehicle]: account.coast_kit };
    const kit = kits[id] || 0;
    await query(
      'UPDATE reward_wallets SET coast_vehicle=$2,coast_kit=$3,coast_kits=$4::jsonb WHERE user_id=$1',
      id,
      kit,
      JSON.stringify(kits)
    );
    return { vehicle: id, kit, balance: account.balance };
  });
}

async function part(uid, item, action) {
  const part = (await coast).PARTS.find((p) => p.id === item);
  if (!part || !['buy', 'equip', 'remove'].includes(action)) reject(400, 'Сэлбэгийн хүсэлт буруу байна.');
  return wallet(uid, async (query, account, post) => {
    if (!(await coast).vehicle(account.coast_vehicle).parts.includes(part))
      reject(409, 'Эхлээд тухайн машинаа сонгоно уу.');
    const [owned] = await query(
      "SELECT id FROM reward_entries WHERE user_id=$1 AND reason='part' AND item=$2",
      item
    );
    if (!owned && action !== 'buy') reject(409, 'Энэ сэлбэгийг эхлээд худалдаж авна уу.');
    if (!owned) await post('part', item, -part.price);
    const kit = action === 'remove' ? account.coast_kit & ~part.bit : account.coast_kit | part.bit;
    await query('UPDATE reward_wallets SET coast_kit=$2 WHERE user_id=$1', kit);
    return { kit, balance: account.balance };
  });
}

async function start(uid, id, expected) {
  const game = (await rules).games.find((g) => g.id === id);
  if (!game) reject(400, 'Тоглоом олдсонгүй.');
  return wallet(uid, async (query, account) => {
    const [earned] = await query(
      `SELECT id FROM reward_entries WHERE user_id=$1 AND reason='game' AND item=$2 AND day=${daySql}`,
      id
    );
    if (earned && id !== 'rally') reject(409, 'Өнөөдрийн оноог авсан байна. Дасгалын горимоор тоглоорой.');
    if (
      id === 'rally' &&
      expected &&
      (expected.vehicle !== account.coast_vehicle || expected.kit !== account.coast_kit)
    )
      reject(409, 'Гараж өөрчлөгдсөн байна. Дахин ачаална уу.');
    const token = randomUUID();
    const seed = randomInt(1, 2147483647);
    await query(
      `INSERT INTO reward_rounds(user_id,token,game,seed,coast_kit,coast_vehicle) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT(user_id) DO UPDATE SET token=$2, game=$3, seed=$4, coast_kit=$5,coast_vehicle=$6,started=clock_timestamp()`,
      token,
      id,
      seed,
      account.coast_kit,
      account.coast_vehicle
    );
    if (id === 'rally') {
      // Competitive rating has no exchange value. Quitting counts as a loss.
      await query('UPDATE reward_wallets SET coast_rating=coast_rating-5 WHERE user_id=$1');
      return { token, seed, kit: account.coast_kit, vehicle: account.coast_vehicle };
    }
    return { token, seed };
  });
}

async function finish(uid, { token, moves }) {
  const { games, verify } = await rules;
  const result = await wallet(uid, async (query, account, post) => {
    const [r] = await query(
      `DELETE FROM reward_rounds WHERE user_id=$1 AND token::text=$2
      RETURNING game,seed,coast_kit,coast_vehicle,EXTRACT(EPOCH FROM (clock_timestamp()-started))*1000 AS elapsed`,
      String(token)
    );
    if (
      !r ||
      !verify(
        games.find((g) => g.id === r.game),
        r.seed,
        moves,
        Number(r.elapsed),
        r.coast_kit,
        r.coast_vehicle
      )
    )
      return null;
    if (r.game === 'rally') {
      await query('UPDATE reward_wallets SET coast_rating=coast_rating+20 WHERE user_id=$1');
      const [earned] = await query(
        `SELECT id FROM reward_entries WHERE user_id=$1 AND reason='game' AND item='rally' AND day=${daySql}`
      );
      if (earned) return { balance: account.balance, prize: 0 };
    }
    await post('game', r.game, prize);
    return { balance: account.balance, prize };
  });
  // Commit consumption even on invalid submissions.
  if (!result) reject(409, 'Тоглолт хүчингүй эсвэл хугацаа дууссан байна. Дахин тоглоорой.');
  return result;
}

function equip(uid, item, couponId) {
  if (typeof item !== 'string' || !Object.hasOwn(themes, item)) reject(400, 'Өнгө олдсонгүй.');
  return wallet(uid, async (query, account, post) => {
    const [owned] = await query(
      "SELECT id FROM reward_entries WHERE user_id=$1 AND reason='theme' AND item=$2",
      item
    );
    if (!owned && themes[item]) {
      let percent = 0;
      if (couponId != null) {
        if (typeof couponId !== 'string' || !/^\d{1,19}$/.test(couponId))
          reject(400, 'Купоны дугаар буруу байна.');
        const [coupon] = await query(
          `UPDATE reward_entries SET coupon_used=true
          WHERE user_id=$1 AND id::text=$2 AND coupon_percent>0 AND NOT coupon_used
          RETURNING coupon_percent`,
          couponId
        );
        if (!coupon) reject(409, 'Купон олдсонгүй эсвэл ашигласан байна.');
        percent = coupon.coupon_percent;
      }
      await post('theme', item, -Math.ceil((themes[item] * (100 - percent)) / 100));
    }
    await query('UPDATE reward_wallets SET theme=$2 WHERE user_id=$1', item);
    return { balance: account.balance };
  });
}

function redeem(uid, item) {
  if (!redemptionEnabled()) reject(403, 'Robux солих үйлчилгээг түр зогсоосон.');
  const pack = catalog().packs.find((p) => p.id === item);
  if (!pack) reject(400, 'Багц олдсонгүй.');
  return wallet(uid, async (query, account, post) => {
    if (!account.linked) reject(403, 'Утсаа холбоно уу.');
    const [order] = await query(
      `INSERT INTO reward_requests(user_id,cost,robux) VALUES ($1,$2,$3)
      ON CONFLICT DO NOTHING RETURNING id`,
      pack.cost,
      pack.robux
    );
    if (!order) reject(409, 'Өмнөх хүсэлт шийдэгдээгүй байна.');
    await post('redeem', String(order.id), -pack.cost);
    return order;
  });
}

async function resolve(id, action, reference, admin) {
  if (!Number.isSafeInteger(id) || !['processing', 'delivered', 'refunded'].includes(action))
    reject(400, 'Хүсэлт буруу байна.');
  const [order] = await rows(db.client, 'SELECT user_id FROM reward_requests WHERE id=$1', id);
  if (!order) reject(404, 'Хүсэлт олдсонгүй.');
  return wallet(order.user_id, async (query, account, post) => {
    const [current] = await query('SELECT * FROM reward_requests WHERE user_id=$1 AND id=$2 FOR UPDATE', id);
    const claiming = current.status === 'pending' && action === 'processing';
    const handling = current.status === 'processing' && current.admin_id === admin && action !== 'processing';
    if (!claiming && !handling) reject(409, 'Энэ хүсэлтийг өөрчлөх боломжгүй.');
    const receipt = action === 'delivered' ? String(reference || '').trim() : null;
    if (action === 'delivered' && (!receipt || receipt.length > 128))
      reject(400, 'Хүргэлтийн дугаарыг оруулна уу.');
    await query(
      `UPDATE reward_requests SET status=$3,admin_id=$4,reference=$5,updated_at=now()
      WHERE user_id=$1 AND id=$2`,
      id,
      action,
      admin,
      receipt
    );
    if (action === 'refunded') {
      if (current.source === 'wheel')
        await query('UPDATE reward_wallets SET tickets=tickets+1 WHERE user_id=$1');
      else await post('refund', String(id), current.cost);
    }
  });
}

function vendor(uid, status, admin = null) {
  if (!Number.isSafeInteger(uid) || !(admin ? ['approved', 'blocked'] : ['pending']).includes(status))
    reject(400, 'Хүсэлт буруу байна.');
  return wallet(uid, async (query, account) => {
    if (admin ? account.vendor === 'none' : account.vendor !== 'none')
      reject(409, 'Хүсэлтийн төлөв өөрчлөгдсөн байна.');
    await query(
      'UPDATE reward_wallets SET vendor=$2,vendor_admin=$3,vendor_updated=now() WHERE user_id=$1',
      status,
      admin
    );
  });
}

async function queue(admin) {
  const vendors = await rows(
    db.client,
    `SELECT u.id,u.username,u.roblox_id,w.vendor FROM reward_wallets w
    JOIN users u ON u.id=w.user_id WHERE w.vendor<>'none' ORDER BY w.vendor_updated DESC`
  );
  const requests = await rows(
    db.client,
    `SELECT r.*,u.username,u.roblox_id FROM reward_requests r JOIN users u ON u.id=r.user_id
    WHERE r.status IN ('pending','processing') ORDER BY r.id`
  );
  return { vendors, requests, admin };
}

module.exports = {
  profile,
  vehicle,
  part,
  claim,
  spin,
  start,
  finish,
  equip,
  redeem,
  resolve,
  vendor,
  queue
};

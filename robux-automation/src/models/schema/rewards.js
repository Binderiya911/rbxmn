const { run, addMissingColumns } = require('./helpers');

module.exports = function rewards(db) {
  run(
    db,
    'arcade wallets',
    `CREATE TABLE IF NOT EXISTS reward_wallets (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
    theme TEXT NOT NULL DEFAULT 'blue',
    vendor TEXT NOT NULL DEFAULT 'none' CHECK (vendor IN ('none','pending','approved','blocked')),
    vendor_admin INTEGER,
    vendor_updated TIMESTAMPTZ
  )`
  );
  run(
    db,
    'points ledger',
    `CREATE TABLE IF NOT EXISTS reward_entries (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES reward_wallets(user_id),
    reason TEXT NOT NULL,
    item TEXT NOT NULL,
    delta INTEGER NOT NULL CHECK (delta <> 0),
    day DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`
  );
  addMissingColumns(db, 'reward_entries', [
    ['coupon_percent', 'INTEGER NOT NULL DEFAULT 0 CHECK (coupon_percent BETWEEN 0 AND 99)'],
    ['coupon_used', 'BOOLEAN NOT NULL DEFAULT false'],
    ['streak_day', 'INTEGER CHECK (streak_day BETWEEN 1 AND 7)'],
    ['tickets_awarded', 'INTEGER NOT NULL DEFAULT 0 CHECK (tickets_awarded >= 0)']
  ]);
  addMissingColumns(db, 'reward_wallets', [['tickets', 'INTEGER NOT NULL DEFAULT 0 CHECK (tickets >= 0)']]);
  addMissingColumns(db, 'reward_wallets', [
    ['coast_vehicle', "TEXT NOT NULL DEFAULT 'kestrel'"],
    ['coast_kits', "JSONB NOT NULL DEFAULT '{}'::jsonb"],
    ['coast_rating', 'INTEGER NOT NULL DEFAULT 1000'],
    ['coast_kit', 'INTEGER NOT NULL DEFAULT 0 CHECK (coast_kit BETWEEN 0 AND 15)']
  ]);
  run(
    db,
    'purchased vehicles',
    "CREATE UNIQUE INDEX IF NOT EXISTS reward_vehicles ON reward_entries(user_id,item) WHERE reason='vehicle'"
  );
  run(
    db,
    'permanent car parts',
    "CREATE UNIQUE INDEX IF NOT EXISTS reward_parts ON reward_entries(user_id,item) WHERE reason='part'"
  );
  run(db, 'reward history', 'CREATE INDEX IF NOT EXISTS reward_history ON reward_entries(user_id,id DESC)');
  run(
    db,
    'daily awards',
    `CREATE UNIQUE INDEX IF NOT EXISTS reward_daily
    ON reward_entries(user_id,day,reason,item) WHERE reason IN ('login','game')`
  );
  run(
    db,
    'owned themes',
    `CREATE UNIQUE INDEX IF NOT EXISTS reward_themes
    ON reward_entries(user_id,item) WHERE reason='theme'`
  );
  run(
    db,
    'arcade rounds',
    `CREATE TABLE IF NOT EXISTS reward_rounds (
    user_id INTEGER PRIMARY KEY REFERENCES reward_wallets(user_id),
    token UUID NOT NULL,
    game TEXT NOT NULL,
    seed INTEGER NOT NULL,
    started TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
  )`
  );
  run(
    db,
    'race setup',
    'ALTER TABLE reward_rounds ADD COLUMN IF NOT EXISTS coast_kit INTEGER NOT NULL DEFAULT 0'
  );
  run(
    db,
    'race vehicle',
    "ALTER TABLE reward_rounds ADD COLUMN IF NOT EXISTS coast_vehicle TEXT NOT NULL DEFAULT 'kestrel'"
  );
  run(
    db,
    'redemption queue',
    `CREATE TABLE IF NOT EXISTS reward_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES reward_wallets(user_id),
    cost INTEGER NOT NULL CHECK(cost > 0),
    robux INTEGER NOT NULL CHECK(robux > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','delivered','refunded')),
    admin_id INTEGER,
    reference TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`
  );
  run(
    db,
    'one open request',
    `CREATE UNIQUE INDEX IF NOT EXISTS reward_open
    ON reward_requests(user_id) WHERE status IN ('pending','processing')`
  );
  // Cost is counted in tickets for wheel prizes and in points for shop orders.
  addMissingColumns(db, 'reward_requests', [
    ['source', "TEXT NOT NULL DEFAULT 'shop' CHECK (source IN ('shop','wheel'))"]
  ]);
  run(
    db,
    'wheel history',
    `CREATE TABLE IF NOT EXISTS reward_spins (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES reward_wallets(user_id),
    nonce UUID NOT NULL,
    slot INTEGER NOT NULL CONSTRAINT reward_spins_slot_50 CHECK(slot BETWEEN 0 AND 49),
    kind TEXT NOT NULL CHECK(kind IN ('points','robux')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    request_id INTEGER UNIQUE REFERENCES reward_requests(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id,nonce)
  )`
  );
  // Widen the original eight-slot constraint without rewriting prior wins.
  run(
    db,
    'expand prize wheel',
    `DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_constraint
        WHERE conrelid='reward_spins'::regclass AND conname='reward_spins_slot_check') THEN
        ALTER TABLE reward_spins DROP CONSTRAINT reward_spins_slot_check,
          ADD CONSTRAINT reward_spins_slot_50 CHECK (slot BETWEEN 0 AND 49);
      END IF;
    END $$`
  );
  run(db, 'recent spins', 'CREATE INDEX IF NOT EXISTS reward_spins_recent ON reward_spins(user_id,id DESC)');
};

// One phone number may serve several Roblox accounts; an account keeps one.
Object.assign(process.env, { DATABASE_URL: '', PGLITE_PATH: '', NODE_ENV: 'test' });
const assert = require('node:assert/strict');
const { db, dbHelpers, driver } = require('../src/models/db');
const applyIdentitySchema = require('../src/models/schema/identity');
const { PhoneController } = require('../src/controllers/phone-controller');
assert.equal(driver, 'pglite');

async function run() {
  await db.ready();
  const { rows: users } = await db.client.query(
    "INSERT INTO users(username, roblox_id) VALUES ('Parent', 1), ('Child', 2) RETURNING id"
  );
  const link = async (userId, phoneNumber) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } };
    await new PhoneController(dbHelpers).link({ body: { phoneNumber }, session: { userId } }, res);
    return res;
  };

  // A database from when a number belonged to one account only.
  await db.client.query('ALTER TABLE phone_links ADD CONSTRAINT phone_links_phone_number_key UNIQUE (phone_number)');
  assert.equal((await link(users[0].id, '99112233')).statusCode, 200);
  assert.equal((await link(users[1].id, '99112233')).statusCode, 409);

  applyIdentitySchema(db);
  await new Promise((resolve, reject) => db.get('SELECT 1 AS ok', [], (e) => (e ? reject(e) : resolve())));
  assert.equal((await link(users[1].id, '99112233')).statusCode, 200, 'a family shares one number');
  assert.equal((await link(users[1].id, '88112233')).statusCode, 409, 'an account keeps the number it has');

  const { rows } = await db.client.query('SELECT user_id FROM phone_links WHERE phone_number = $1 ORDER BY user_id', ['99112233']);
  assert.deepEqual(rows.map((row) => row.user_id), users.map((user) => user.id));
  console.log('phone-sharing-test passed');
  process.exit(0);
}
run().catch((error) => { console.error(error); process.exit(1); });

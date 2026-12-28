// The dashboard page and every /admin route, asked for without an admin
// session; and what one signed-in buyer's page load costs the database.
process.env.DATABASE_URL = '';
process.env.NODE_ENV = 'test';
const assert = require('node:assert/strict');
const axios = require('axios');
const { encryptSecret } = require('../src/services/credentials');
const { db } = require('../src/models/db');

// Lets the test sign in as whoever it likes.
const authPath = require.resolve('../src/routes/auth');
const realAuth = require(authPath);
require.cache[authPath].exports = (app, ...rest) => {
  realAuth(app, ...rest);
  app.get('/test-session', (req, res) => { Object.assign(req.session, JSON.parse(req.query.set)); res.sendStatus(200); });
};
const app = require('../src/app');
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36' };

(async () => {
  await db.ready();
  const query = (sql, params) => db.client.query(sql, params);
  const { rows: [admin] } = await query("INSERT INTO admins(username, password_hash) VALUES('t', 'x') RETURNING id");
  const { rows: [user] } = await query("INSERT INTO users(username, roblox_id) VALUES('buyer', '555') RETURNING id");
  await query("INSERT INTO settings(key, value) VALUES('group_id', '900') ON CONFLICT(key) DO UPDATE SET value = '900'");
  await query("INSERT INTO phone_links(user_id, phone_number) VALUES($1, '99112233')", [user.id]);
  await query("INSERT INTO seller_bots(admin_id, username, roblox_id, cookie, is_active) VALUES($1, 'bot', '1', $2, true)", [admin.id, encryptSecret('stub')]);

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const ask = (path, { cookie, method = 'GET' } = {}) => fetch(base + path, {
    method, redirect: 'manual', headers: { ...UA, ...(cookie && { cookie }) }
  });
  const signIn = async (set) => (await ask(`/test-session?set=${encodeURIComponent(JSON.stringify(set))}`))
    .headers.get('set-cookie').split(';')[0];

  try {
    const buyer = await signIn({ userId: user.id });
    const gone = await signIn({ adminId: 999999 });
    for (const cookie of [undefined, buyer, gone]) {
      for (const path of ['/admin', '/admin/', '/ADMIN', '/admin.html', '/%61dmin.html', '/js/../admin.html', '/views/admin.html']) {
        const response = await ask(path, { cookie });
        assert.notEqual(response.status, 200, `${path} was served without an admin session`);
        assert.doesNotMatch(await response.text(), /admin-nav|logout-btn/, path);
      }
      const page = await ask('/admin', { cookie });
      assert.equal(page.status, 302);
      assert.equal(page.headers.get('location'), '/admin-login');
    }
    assert.equal((await ask('/admin-login')).status, 200, 'no redirect loop');

    const owner = await signIn({ adminId: admin.id });
    const dashboard = await ask('/admin', { cookie: owner });
    const html = await dashboard.text();
    assert.equal(dashboard.status, 200);
    assert.match(html, /logout-btn/);
    assert.equal(dashboard.headers.get('cache-control'), 'no-store');
    const nonce = /'nonce-([^']+)'/.exec(dashboard.headers.get('content-security-policy'))[1];
    assert.ok(html.match(/<script[^>]*>/g).every((tag) => tag.includes(nonce)));

    // Every registered /admin route, read off the router, so a new one that
    // forgets its check fails here.
    const open = new Set(['POST /admin/login', 'POST /admin/register']);
    const routes = app._router.stack.filter((layer) => layer.route).flatMap(({ route }) => [route.path].flat()
      .flatMap((path) => Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${path}`)))
      .filter((name) => / \/admin\//.test(name) && !open.has(name));
    assert.ok(routes.length > 40, `found only ${routes.length} admin routes`);
    for (const name of routes) {
      const [method, path] = name.split(' ');
      for (const cookie of [undefined, buyer]) {
        const { status } = await ask(path.replace(/:\w+\((\w+)[^)]*\)/g, '$1').replace(/:\w+/g, '1'), { method, cookie });
        assert.equal(status, 401, `${name} answered ${status} without an admin session`);
      }
    }
    console.log(`  ✓ dashboard page and ${routes.length} admin routes refuse anyone but an admin`);

    // --- database trips ---
    const asked = [];
    axios.get = async (url) => {
      asked.push(url);
      if (/groups\/roles/.test(url)) return { data: { data: [{ group: { id: 900 } }] } };
      if (/payout-eligibility/.test(url)) return { data: { usersGroupPayoutEligibility: { 555: 'Eligible' } } };
      throw Object.assign(new Error('stub'), { response: { status: 404 } });
    };
    axios.post = async () => { throw new Error('a check must never POST'); };
    let trips = 0;
    const run = db.client.query.bind(db.client);
    db.client.query = (...args) => { trips += 1; return run(...args); };
    const cost = async (path) => {
      trips = 0;
      const response = await ask(path, { cookie: buyer });
      return { trips, body: await response.json() };
    };

    await cost('/order/eligibility'); // the first visit records the membership
    const access = await cost('/order/eligibility');
    assert.equal(access.body.methods.group.eligible, true, 'a member Roblox will pay has VIP, with no order here');
    assert.equal(access.body.methods.group.hasPurchase, false);
    assert.ok(access.trips <= 5, `eligibility made ${access.trips} database trips`);
    assert.ok(!asked.some((url) => /join-requests/.test(url)), 'a member has no join request to look up');
    const profile = await cost('/profile');
    assert.equal(profile.body.phoneLinked, true);
    assert.equal(profile.body.level.totalPurchasedRobux, 0);
    assert.ok(profile.trips <= 3, `profile made ${profile.trips} database trips`);
    console.log(`  ✓ eligibility costs ${access.trips} database trips, profile ${profile.trips}`);
    console.log('Admin gate tests passed');
  } finally { server.close(); }
  process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });

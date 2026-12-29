// The access rules every route file draws from.
//
// Defined once so that "which routes are public" is a question with one
// answer, readable in one place, rather than a middleware array copy-pasted
// down a 400-line file.

const {
  requireBrowserContext,
  noStore,
  publicDataLimiter
} = require('../middleware/anti-scraping');
const { buyerId } = require('../services/guest-buyer');

// A signed-in customer. Admin routes use requireAdminAuth instead — the two
// session flags are separate, so a customer session can never reach an admin
// route by accident.
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  // `guest` tells the checkout there may be an order placed without signing in.
  return res.status(401).json({ success: false, error: 'Authentication required', ...(req.session?.guest && { guest: true }) });
}

// Whoever placed the order: a signed-in customer, or a guest who only gave a
// username. For the few routes that act on one order and check who owns it.
function requireBuyer(req, res, next) {
  if (buyerId(req)) return next();
  return res.status(401).json({ success: false, error: 'Authentication required' });
}

// The public catalogue endpoints: readable without a login, which is exactly
// why they're the ones worth mirroring. This chain demands the request
// actually came from our own front end and caps how fast it can be asked for.
//
// Signed-in routes don't need it — a session is already a much higher bar
// than a forged User-Agent.
const publicData = [publicDataLimiter, requireBrowserContext, noStore];

// Paths whose responses are personalised by session. Applied as a prefix
// match so a shared cache never holds one user's orders where another can be
// handed them.
const PRIVATE_PATH_PREFIXES = [
  '/profile', '/guest', '/gamepasses', '/transactions', '/gift-cards', '/admin'
];

module.exports = { requireAuth, requireBuyer, publicData, PRIVATE_PATH_PREFIXES };

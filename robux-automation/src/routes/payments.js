// Server-to-server confirmations and hosted checkout configuration.
const bodyParser = require('body-parser');
const { writeLimiter, noStore } = require('../middleware/anti-scraping');

// Bonum's HMAC is over the exact bytes it sent. The app-wide JSON parser
// keeps a copy of those bytes for this path (see the `verify` hook in
// app.js); this catches any other content type, so the handler always has a
// raw body to check. body-parser skips a stream another parser already read.
const rawBodyFallback = bodyParser.raw({ type: () => true, limit: '64kb' });

// The webhook path is exempted from the site-wide scraper filter — see
// GATEWAY_CALLBACK_PATHS in anti-scraping.js.

function registerPaymentRoutes(app, { paymentController }) {
  app.post('/payments/wire/webhook', rawBodyFallback,
    paymentController.handleWireWebhook.bind(paymentController));

  // Bonum's server-to-server notification. Authenticated by the
  // x-checksum-v2 HMAC, which the handler checks before reading anything.
  // Not behind writeLimiter: that bucket is per-IP, and every Bonum webhook
  // comes from the same few addresses — a busy hour must not lock payments
  // out. The global limiter still applies.
  app.post(
    '/payments/bonum/webhook',
    rawBodyFallback,
    paymentController.handleBonumWebhook.bind(paymentController)
  );

  // Whether the storefront can take payment.
  app.get(
    '/payments/methods',
    noStore,
    paymentController.getPaymentMethods.bind(paymentController)
  );
}

module.exports = registerPaymentRoutes;

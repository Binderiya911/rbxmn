const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { noStore, writeLimiter } = require('../middleware/anti-scraping');
const { requireAuth } = require('./guards');
const { requireOwner } = require('../middleware/admin-auth');
const rewards = require('../services/rewards');

const endpoint = (handler) => async (req, res, next) => {
  try {
    const result = await handler(req, res);
    if (!res.headersSent) res.json({ success: true, ...result });
  } catch (error) {
    if (error.rewardStatus)
      return res.status(error.rewardStatus).json({ success: false, error: error.message });
    if (error.code === '23505')
      return res.status(409).json({ success: false, error: 'Давхардсан бүртгэл байна.' });
    next(error);
  }
};

module.exports = function registerRewards(
  app,
  { giftCardController, paymentController },
  { requireAdminAuth, dbHelpers }
) {
  const router = express.Router();
  const gamesEnabled = process.env.ARCADE_GAMES_ENABLED === '1';
  app.use('/rewards', noStore, router);
  router.use((req, res, next) => {
    if (
      req.method !== 'POST' ||
      (req.is('application/json') &&
        (!req.get('sec-fetch-site') || req.get('sec-fetch-site') === 'same-origin'))
    )
      return next();
    res.status(403).json({ success: false, error: 'Хүсэлт зөвшөөрөгдөөгүй.' });
  });

  router.get(
    '/',
    endpoint(async (req) => ({
      ...(await rewards.profile(req.session.userId)),
      gamesEnabled,
    }))
  );
  router.get(
    '/manage',
    requireAdminAuth,
    endpoint(async (req) => ({
      ...(await rewards.queue(req.admin.id)),
      owner: req.admin.role === 'owner'
    }))
  );
  router.post(
    '/manage/vendor',
    requireOwner,
    writeLimiter,
    endpoint((req) => rewards.vendor(req.body.id, req.body.status, req.admin.id))
  );
  router.post(
    '/manage/request',
    requireAdminAuth,
    writeLimiter,
    endpoint((req) => rewards.resolve(req.body.id, req.body.status, req.body.reference, req.admin.id))
  );

  if (!gamesEnabled) {
    router.post(['/start', '/finish', '/vehicles', '/parts'], (req, res) =>
      res.status(403).json({ success: false, error: 'Тоглоомууд удахгүй нээгдэнэ.', code: 'COMING_SOON' })
    );
  }
  router.use(requireAuth);
  const rounds = rateLimit({
    windowMs: 60000,
    max: 40,
    keyGenerator: (req) => String(req.session.userId),
    message: { success: false, error: 'Түр хүлээгээд дахин тоглоорой.' }
  });
  router.post(
    '/vehicles',
    writeLimiter,
    endpoint((req) => rewards.vehicle(req.session.userId, req.body.item, req.body.action))
  );
  router.post(
    '/parts',
    writeLimiter,
    endpoint((req) => rewards.part(req.session.userId, req.body.item, req.body.action))
  );
  router.post(
    '/start',
    rounds,
    endpoint((req) => rewards.start(req.session.userId, req.body.game, req.body.loadout))
  );
  router.post(
    '/finish',
    rounds,
    endpoint((req) => rewards.finish(req.session.userId, req.body))
  );
  router.post(
    '/claim',
    writeLimiter,
    endpoint((req) => rewards.claim(req.session.userId))
  );
  router.post(
    '/spin',
    writeLimiter,
    endpoint((req) => rewards.spin(req.session.userId, req.body.nonce))
  );
  router.post(
    '/theme',
    writeLimiter,
    endpoint((req) => rewards.equip(req.session.userId, req.body.item, req.body.couponId))
  );
  router.post(
    '/redeem',
    writeLimiter,
    endpoint((req) => rewards.redeem(req.session.userId, req.body.item))
  );
  router.post(
    '/apply',
    writeLimiter,
    endpoint((req) => rewards.vendor(req.session.userId, 'pending'))
  );

  // Vendor inventory is the buyer's existing single-use gift cards. Creation
  // never reveals a code. Only normal payment confirmation can activate it.
  router.use('/vendor', async (req, res, next) => {
    try {
      const { player } = await rewards.profile(req.session.userId);
      if (player.vendor !== 'approved')
        return res.status(403).json({ success: false, error: 'Борлуулагчийн эрх шаардлагатай.' });
      next();
    } catch (error) {
      next(error);
    }
  });
  router.get('/vendor/cards', giftCardController.mine.bind(giftCardController));
  router.post('/vendor/cards', writeLimiter, giftCardController.create.bind(giftCardController));
  router.post(
    '/vendor/:id/pay',
    writeLimiter,
    endpoint(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1)
        return res.status(400).json({ success: false, error: 'Картын дугаар буруу байна.' });
      const card = await new Promise((resolve, reject) =>
        dbHelpers.getGiftCardById(id, (err, row) => (err ? reject(err) : resolve(row)))
      );
      if (!card || card.purchaser_user_id !== req.session.userId || card.status !== 'awaiting_payment') {
        return res.status(409).json({ success: false, error: 'Төлөх боломжгүй карт байна.' });
      }
      await paymentController.startCheckout(
        res,
        {
          entityType: 'gift_card', entityId: card.id,
          reference: card.payment_reference,
          amountMnt: card.price_mnt,
          returnPath: '/arcade#vendor'
        },
        req
      );
    })
  );
};

// Ordering with only a Roblox username. See services/guest-buyer.js.
const { promisify } = require('node:util');
const { noStore, writeLimiter, requireBrowserContext } = require('../middleware/anti-scraping');
const guests = require('../services/guest-buyer');

const refuse = (res, status, error, reason) => res.status(status).json({ success: false, error, ...(reason && { reason }) });

// Someone who signed in meanwhile orders as themselves.
function signedOutOnly(req, res, next) {
  if (req.session.userId) return refuse(res, 409, 'Та Roblox аккаунтаараа нэвтэрсэн байна. Хуудсаа шинэчилнэ үү.', 'account_changed');
  next();
}

module.exports = function registerGuestRoutes(app, { gamepassController }, { dbHelpers }) {
  // Whose account is it? The buyer sees the name and picture before paying.
  app.post('/guest/recipient', writeLimiter, requireBrowserContext, noStore, signedOutOnly, async (req, res) => {
    const name = guests.cleanName(req.body?.username);
    if (!name) return refuse(res, 400, 'Roblox нэрээ шалгана уу. 3–20 тэмдэгт, зөвхөн латин үсэг, тоо, доогуур зураас байна.');
    try {
      const found = await guests.findRecipient(name);
      if (!found) return refuse(res, 404, `@${name} нэртэй Roblox аккаунт олдсонгүй. Username-ээ шалгаад дахин бичнэ үү.`);
      req.session.guestRecipient = { robloxId: found.robloxId, username: found.username };
      res.json({
        success: true,
        user: { id: found.robloxId, username: found.username, displayName: found.displayName, avatar: await guests.headshot(found.robloxId) }
      });
    } catch (error) {
      console.error('Looking up a Roblox username failed:', error.message);
      refuse(res, 502, 'Roblox хариу өгсөнгүй. Түр хүлээгээд дахин оролдоно уу.');
    }
  });

  // An admin delivers it: Robux to the account, or a fruit in the game.
  app.post('/guest/orders', writeLimiter, noStore, signedOutOnly, async (req, res) => {
    const chosen = req.session.guestRecipient;
    if (!chosen || String(req.body?.recipientId) !== chosen.robloxId) {
      return refuse(res, 409, 'Хүлээн авах аккаунт өөрчлөгдсөн байна. Нэрээ дахин бичнэ үү.', 'account_changed');
    }
    try {
      const guest = req.session.guest;
      if (guest?.robloxId !== chosen.robloxId) {
        // Never hand back an order for another account as if it were this one.
        if (guest && await promisify(dbHelpers.getActiveOrderForUser)(guest.id)) {
          return refuse(res, 409, `@${guest.username} аккаунтын захиалга дуусаагүй байна.`, 'guest_order_open');
        }
        req.session.guest = await guests.createGuest(dbHelpers, chosen);
      }
    } catch (error) {
      console.error('Starting a guest order failed:', error.message);
      return refuse(res, 500, 'Захиалга үүсгэж чадсангүй. Дахин оролдоно уу.');
    }
    return req.body.fruitId === undefined
      ? gamepassController.createManualOrder(req, res)
      : gamepassController.createFruitOrder(req, res);
  });

  // The orders placed from this browser, in the shape /profile answers.
  app.get('/guest/orders', noStore, signedOutOnly, async (req, res) => {
    const { guest } = req.session;
    if (!guest) return refuse(res, 401, 'Захиалга олдсонгүй.');
    try {
      const gamePasses = await promisify(dbHelpers.getGamePassesByUserId)(guest.id);
      res.json({ success: true, user: { id: guest.robloxId, username: guest.username }, gamePasses });
    } catch (error) {
      console.error('Reading guest orders failed:', error.message);
      refuse(res, 500, 'Захиалга уншиж чадсангүй.');
    }
  });
};

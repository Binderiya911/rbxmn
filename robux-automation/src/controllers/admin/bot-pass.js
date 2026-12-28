// The owner's bench for one question: can the bot see, open and buy this game
// pass? Nobody has to sign in to Roblox as the bot to find out, and a purchase
// goes through the same call a real delivery uses.
const RobloxGroup = require('../../services/roblox-group');
const robuxSend = require('../../services/robux-send');
const { ACTIONS, recordAdminAction } = require('../../services/audit');

// A test should cost next to nothing. Real orders never come through here.
const MAX_TEST_PRICE = 50;

const isId = (value) => /^\d{1,20}$/.test(value);

// One part of the check failing should not hide the others.
async function answer(question) {
  try {
    return await question;
  } catch (error) {
    console.error('Bot pass check failed:', error.response?.status || error.message);
    return null;
  }
}

module.exports = {
  // The bot, or null after refusing the request.
  async botForTest(res) {
    const bot = await new Promise((resolve, reject) => {
      this.dbHelpers.getActiveSellerBot((error, row) => (error ? reject(error) : resolve(row)));
    });
    if (bot?.cookie && bot.roblox_id) return bot;
    res.status(503).json({ success: false, error: 'Bot аккаунт холбогдоогүй байна.' });
    return null;
  },

  // GET /admin/bot/pass/:passId?universeId= — reads only.
  async checkBotPass(req, res) {
    const passId = String(req.params.passId || '');
    const universeId = String(req.query.universeId || '').trim();
    if (!isId(passId) || (universeId && !isId(universeId))) {
      return res.status(400).json({ success: false, error: 'ID зөвхөн тоо байна.' });
    }
    try {
      const bot = await this.botForTest(res);
      if (!bot) return;
      const product = await this.RobloxAuth.getGamePassProductInfo(passId);
      const [owned, friend, game] = await Promise.all([
        answer(RobloxGroup.botOwnsGamePass(bot.cookie, bot.roblox_id, passId)),
        answer(robuxSend.friendStatus(bot, product.sellerId)),
        universeId ? answer(RobloxGroup.getPlayability(universeId, bot.cookie)) : null
      ]);
      res.json({
        success: true,
        botUsername: bot.username,
        isForSale: product.isForSale,
        price: product.priceInRobux || null,
        sellerId: String(product.sellerId || ''),
        maxPrice: MAX_TEST_PRICE,
        owned,
        friend,
        game
      });
    } catch (error) {
      console.error('Check bot pass error:', error.response?.status || error.message);
      res.status(502).json({ success: false, error: 'Roblox-оос Game Pass-ийн мэдээлэл авч чадсангүй.' });
    }
  },

  // POST /admin/bot/friend { robloxId } — accepts a request the bot already has.
  async acceptBotFriend(req, res) {
    const robloxId = String(req.body.robloxId || '');
    if (!isId(robloxId)) return res.status(400).json({ success: false, error: 'ID зөвхөн тоо байна.' });
    try {
      const bot = await this.botForTest(res);
      if (!bot) return;
      if (await robuxSend.ensureFriendship(bot, robloxId) !== 'friends') {
        return res.status(409).json({ success: false, error: 'Энэ аккаунтаас bot руу найзын хүсэлт ирээгүй байна.' });
      }
      res.json({ success: true, message: 'Bot найзын хүсэлтийг зөвшөөрлөө.' });
    } catch (error) {
      console.error('Accept bot friend error:', error.response?.status, JSON.stringify(error.response?.data || error.message).slice(0, 300));
      res.status(502).json({ success: false, error: 'Roblox хүсэлтийг зөвшөөрүүлсэнгүй. Дахин оролдоно уу.' });
    }
  },

  // POST /admin/bot/pass/:passId/buy { expectedPrice } — spends the bot's Robux.
  // The price is the one the owner confirmed on screen, and it has to still be
  // the price.
  async buyBotPass(req, res) {
    const passId = String(req.params.passId || '');
    const expectedPrice = Number(req.body.expectedPrice);
    if (!isId(passId) || !Number.isInteger(expectedPrice) || expectedPrice < 1) {
      return res.status(400).json({ success: false, error: 'Game Pass ID эсвэл үнэ буруу байна.' });
    }
    if (expectedPrice > MAX_TEST_PRICE) {
      return res.status(400).json({ success: false, error: `Туршилтаар ${MAX_TEST_PRICE} Robux хүртэл л авна.` });
    }
    try {
      const bot = await this.botForTest(res);
      if (!bot) return;
      const product = await this.RobloxAuth.getGamePassProductInfo(passId);
      if (!product.isForSale || product.priceInRobux !== expectedPrice) {
        return res.status(409).json({ success: false, error: 'Game Pass зарагдахгүй байна эсвэл үнэ нь өөрчлөгдсөн. Дахин шалгана уу.' });
      }

      let refusal = null;
      try {
        await RobloxGroup.buyGamePass({
          gamePassId: passId,
          productId: product.productId,
          expectedPrice,
          cookie: bot.cookie,
          totpSecret: bot.totp_secret
        });
      } catch (error) {
        refusal = error;
      }
      // Roblox's own words: they are the result of the test.
      const reason = refusal && (refusal.response
        ? `Roblox ${refusal.response.status}: ${JSON.stringify(refusal.response.data || '').slice(0, 200)}`
        : refusal.message);
      await recordAdminAction(this.dbHelpers, req, ACTIONS.BOT_TEST_PURCHASE, {
        entityType: 'game_pass', entityId: passId,
        details: { price: expectedPrice, bought: !refusal, reason }
      });
      if (refusal) return res.status(409).json({ success: false, error: reason });
      res.json({ success: true, message: `Bot ${expectedPrice} Robux-аар амжилттай авлаа.` });
    } catch (error) {
      console.error('Bot test purchase error:', error.response?.status || error.message);
      res.status(502).json({ success: false, error: 'Roblox-той холбогдож чадсангүй. Дахин шалгана уу.' });
    }
  }
};

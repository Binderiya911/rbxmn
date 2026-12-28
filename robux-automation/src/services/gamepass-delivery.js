// Delivering «Энгийн цэнэглэлт»: the bot buys the buyer's own Game Pass.
//
// Two halves. Before payment, botSeesPass answers whether the bot could buy the
// pass at all, so nobody pays for one it cannot reach. After payment,
// attemptGamePassDelivery buys it, once. Whatever stops that purchase leaves the
// order in the admin queue with the reason, where the same button runs
// deliverGamePass again.
const crypto = require('crypto');
const RobloxGroup = require('./roblox-group');
const orders = require('./orders');
const { ORDER_STATUS } = require('./order-status');
const { ACTIONS, recordSystemAction } = require('./audit');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const preflight = (message) => Object.assign(new Error(message), { preflight: true });

function activeBot(dbHelpers) {
  return new Promise((resolve, reject) => {
    dbHelpers.getActiveSellerBot((error, row) => (error ? reject(error) : resolve(row)));
  });
}

async function requireBot(dbHelpers) {
  const bot = await activeBot(dbHelpers);
  if (!bot?.cookie) throw preflight('Seller bot аккаунт тохируулагдаагүй тул худалдан авалт хийх боломжгүй.');
  return bot;
}

/**
 * Could the bot buy this pass right now? It has to be on sale at our price and
 * sit in a game the bot's own account may open. A pass made a second ago can
 * take a moment to show, hence the repeats. Not being able to tell counts as no.
 *
 * @returns {Promise<{ seen: boolean, reason: string|null }>}
 */
async function botSeesPass(dbHelpers, RobloxAuth, { gamePassId, universeId, price }, { tries = 3, delayMs = 1500 } = {}) {
  const bot = await activeBot(dbHelpers);
  if (!bot?.cookie) return { seen: false, reason: 'no_bot' };

  let reason = null;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt) await wait(delayMs);
    try {
      const [product, game] = await Promise.all([
        RobloxAuth.getGamePassProductInfo(gamePassId),
        RobloxGroup.getPlayability(universeId, bot.cookie)
      ]);
      if (!product.isForSale || product.priceInRobux !== price) reason = 'not_for_sale';
      else if (!game?.playable) reason = `game_${game?.status || 'unknown'}`;
      else return { seen: true, reason: null };
    } catch (error) {
      reason = `roblox_${error.response?.status || error.code || 'error'}`;
    }
  }
  console.warn(`Bot cannot see game pass ${gamePassId} in universe ${universeId}: ${reason}`);
  return { seen: false, reason };
}

// The same UUID-shaped key for the same order and pass, every time. Roblox
// uses it to recognise a repeated purchase request, so pressing "deliver"
// twice — or retrying after a timeout whose outcome is unknown — cannot buy
// the pass a second time.
function purchaseIdempotencyKey(order) {
  const hex = crypto.createHash('sha256')
    .update(`rbxmn-gamepass-order-${order.id}-${order.roblox_gamepass_id}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// Whether the seller bot — the account that buys and pays — already owns
// this order's pass. Checked with the bot's own login rather than an Open
// Cloud key, so it cannot drift onto a different account.
async function verifyBotOwnsPass(dbHelpers, order) {
  const bot = await requireBot(dbHelpers);
  const sellerUserId = bot.roblox_id
    ? String(bot.roblox_id)
    : (await RobloxGroup.getAuthenticatedBotUser(bot.cookie)).robloxId;
  const owned = await RobloxGroup.botOwnsGamePass(bot.cookie, sellerUserId, order.roblox_gamepass_id);
  return { owned, sellerUserId };
}

// Buys the pass this order is waiting on, with the seller bot's credential.
//
// Every guard here answers the same question: is the bot about to spend its
// Robux on exactly the listing this order was priced against? The pass has
// to belong to the buyer named on the order, and it has to still cost what
// the order recorded — otherwise a buyer could raise their pass price after
// ordering, or a tampered row could aim the bot's balance at any creator on
// Roblox. Roblox re-checks both server-side from the values sent with the
// charge; these checks exist so a mismatch is refused here, with a message
// that says which fact moved.
async function purchaseGamePassForOrder(dbHelpers, RobloxAuth, order) {
  const bot = await requireBot(dbHelpers);

  // Is the bot's saved login still a login? Roblox answers an expired one
  // with confusing errors further down ("Invalid arguments"), so ask first
  // and say plainly what to fix.
  try {
    await RobloxGroup.getAuthenticatedBotUser(bot.cookie);
  } catch (error) {
    if (error.response?.status === 401) {
      throw preflight('Bot аккаунтын Roblox нэвтрэлт (cookie) хүчингүй болсон байна. Admin / Групп / Bot хэсэгт шинэ cookie оруулна уу.');
    }
    throw Object.assign(error, { preflight: true });
  }

  const withUser = await orders.getOrderWithUser(dbHelpers, order.id);
  let product;
  try {
    product = await RobloxAuth.getGamePassProductInfo(order.roblox_gamepass_id);
  } catch (error) {
    throw Object.assign(error, { preflight: true });
  }

  if (!product.isForSale) throw preflight('Энэ Game Pass одоогоор худалдаанд байхгүй байна.');
  if (product.sellerId !== Number(withUser?.roblox_id)) {
    throw preflight('Game Pass захиалагчийн Roblox аккаунтынх биш байна.');
  }
  if (product.priceInRobux !== Number(order.listed_price)) {
    throw preflight(`Game Pass-ийн үнэ өөрчлөгдсөн байна (Roblox: ${product.priceInRobux} Robux, захиалга: ${order.listed_price} Robux).`);
  }

  return RobloxGroup.buyGamePass({
    gamePassId: order.roblox_gamepass_id,
    // The purchase URL takes the pass's *product* id, not its game pass id.
    productId: product.productId,
    // From the order row, which the listing was just checked against above.
    expectedPrice: Number(order.listed_price),
    idempotencyKey: purchaseIdempotencyKey(order),
    cookie: bot.cookie,
    totpSecret: bot.totp_secret
  });
}

// Did Roblox answer "no"? Then nothing was charged and the order can go back in
// the queue. A timeout or a server error leaves it open, and so does a 408.
function wasRefused(error) {
  const status = error.response?.status;
  return Boolean(error.preflight || error.csrfFailure || error.code === 'PURCHASE_REFUSED'
    || (status >= 400 && status < 500 && status !== 408));
}

/**
 * Takes the delivery lock, buys the pass unless the bot already has it, and
 * completes the order once Roblox shows the bot owning it.
 *
 * Outcomes that are not a delivery:
 *   already_processing — someone else holds the lock
 *   refused            — nothing was bought; the order is back in the queue
 *   unclear            — Robux may have moved; locked until an admin looks
 *
 * @returns {Promise<{ delivered: boolean, reason?: string, message?: string,
 *                     purchased?: boolean, sellerUserId?: string }>}
 */
async function deliverGamePass(dbHelpers, RobloxAuth, order) {
  if (!await orders.claimForFulfillment(dbHelpers, order.id)) {
    return { delivered: false, reason: 'already_processing' };
  }

  let verification;
  try {
    verification = await verifyBotOwnsPass(dbHelpers, order);
  } catch (error) {
    await orders.releaseFulfillmentClaim(dbHelpers, order.id, error.message);
    if (error.preflight) return { delivered: false, reason: 'refused', message: error.message };
    throw error;
  }

  // Not owning it yet is the ordinary case rather than a failure.
  let purchase = null;
  if (!verification.owned) {
    try {
      purchase = await purchaseGamePassForOrder(dbHelpers, RobloxAuth, order);
    } catch (error) {
      if (wasRefused(error)) {
        await orders.releaseFulfillmentClaim(dbHelpers, order.id, error.message);
        return { delivered: false, reason: 'refused', message: error.message };
      }
      // A timeout may mean Roblox accepted the purchase. Keep the lock
      // until an operator checks history, including before any refund.
      await orders.recordFulfillmentError(dbHelpers, order.id, error.message);
      return {
        delivered: false,
        reason: 'unclear',
        message: 'Худалдан авалтын үр дүн тодорхойгүй. Дахин худалдан авах, төлбөр буцаахаас өмнө Roblox гүйлгээг шалгаж, гацсан захиалгыг шийдвэрлэнэ үү.'
      };
    }

    // Ownership stays the thing that completes an order. Roblox accepting
    // the charge is a claim about a payment; the inventory is the delivery.
    // Closing the order on the first without the second would mark Robux
    // delivered on the strength of a promise.
    verification = await verifyBotOwnsPass(dbHelpers, order).catch(() => null);
    if (!verification?.owned) {
      await orders.recordFulfillmentError(dbHelpers, order.id, 'Purchase accepted but pass ownership is unconfirmed.');
      return {
        delivered: false,
        reason: 'unclear',
        message: 'Худалдан авалт амжилттай гэж хариулсан ч Roblox inventory баталгаажаагүй байна. Гүйлгээг шалгаж гацсан захиалгыг шийдвэрлэнэ үү.'
      };
    }
  }

  await orders.markCompleted(dbHelpers, order.id);
  return { delivered: true, purchased: Boolean(purchase), sellerUserId: verification.sellerUserId };
}

// What the audit log keeps about a delivery, whoever started it.
function deliveryDetails(order, outcome) {
  return {
    route: 'gamepass',
    gamePassId: order.roblox_gamepass_id,
    deliveredRobux: order.delivered_robux || order.price,
    verifiedVia: 'inventory_api',
    sellerUserId: outcome.sellerUserId,
    // Whether this run spent Robux, and what Roblox charged for it.
    purchasedNow: outcome.purchased,
    robuxSpent: outcome.purchased ? Number(order.listed_price) : 0
  };
}

/** The purchase that follows a confirmed payment, with nobody pressing anything. */
async function attemptGamePassDelivery(dbHelpers, RobloxAuth, order) {
  if (order.delivery_method !== 'gamepass' || !order.roblox_gamepass_id
      || order.status !== ORDER_STATUS.FULFILLMENT_PENDING) {
    return { delivered: false, reason: 'not_ready' };
  }
  const outcome = await deliverGamePass(dbHelpers, RobloxAuth, order);
  if (outcome.reason === 'already_processing') return outcome;

  await recordSystemAction(
    dbHelpers,
    outcome.delivered ? ACTIONS.ORDER_FULFILLED : ACTIONS.ORDER_FULFILLMENT_FAILED,
    {
      entityType: 'order',
      entityId: order.id,
      details: outcome.delivered
        ? { automatic: true, ...deliveryDetails(order, outcome) }
        : {
          automatic: true,
          route: 'gamepass',
          purchaseMayHaveLanded: outcome.reason === 'unclear',
          requeued: outcome.reason === 'refused',
          error: outcome.message
        }
    }
  );
  return outcome;
}

module.exports = {
  activeBot, botSeesPass, deliverGamePass, deliveryDetails, attemptGamePassDelivery };

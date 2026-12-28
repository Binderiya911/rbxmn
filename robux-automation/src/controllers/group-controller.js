const { hasDeliveredOrder } = require('../services/group-eligibility');
const { loadBuyerContext } = require('../services/buyer-context');
const { checkBuyerVip } = require('../services/group-delivery');
const { vipCapacity } = require('../services/group-balance');
const { getMethodSwitches, isMethodEnabled } = require('../services/delivery-methods');
const { messengerUrl, contactUrl } = require('../services/manual-route');
const robuxSend = require('../services/robux-send');

// Where a buyer goes when the group payout cannot serve them yet. The Game
// Pass route while it is open; otherwise the manual Messenger route, which
// has no precondition at all — see services/manual-route.js.
async function fallbackRoute(dbHelpers) {
  return await isMethodEnabled(dbHelpers, 'gamepass') ? 'gamepass' : 'manual';
}

// What the storefront may know about a buyer's VIP. Roblox's payout answer
// decides (see group-vip.js); `hasPurchase` only words the payment notice.
function describeVip(vip, hasPurchase) {
  return {
    status: vip.status,
    eligible: vip.eligible,
    isMember: vip.isMember,
    requiredDays: vip.requiredDays,
    daysRemaining: vip.daysRemaining,
    estimated: vip.estimated,
    unlocksAt: vip.eligible ? null : vip.unlocksAt,
    hasPurchase
  };
}

// The buyer-facing side of the membership clock. Its whole reason for
// existing is that the 14-day requirement is unsatisfiable on demand: someone
// who joins the group at checkout still cannot be paid out for two weeks. So
// buyers need a way to join — and start the clock — well before they order,
// and a way to see how much longer they have to wait.
class GroupController {
  constructor(dbHelpers) {
    this.dbHelpers = dbHelpers;
  }

  // Whether the Gamepass fallback can actually run for this session, and
  // whether the buyer still has a choice to make. One authorized experience
  // means no choice at all — the server picks it — so the client should not
  // render a selector for it.
  describeGamepassAvailability(req, enabled) {
    // Switched off by an admin, or never opened — see delivery-methods.js.
    // Reported as an explicit state rather than an empty universe list, because
    // "you granted us no experience" and "this route no longer exists" need
    // different things from the buyer.
    if (!enabled) {
      return {
        available: false,
        needsUniverseChoice: false,
        universeIds: [],
        disabled: true
      };
    }

    const universeIds = (req.session.authorizedUniverseIds || []).map(String);
    return {
      available: universeIds.length > 0,
      needsUniverseChoice: universeIds.length > 1,
      universeIds
    };
  }

  // GET /group/membership — checks Roblox live and returns the countdown.
  // Also the call that starts the clock for someone who joined on their own,
  // since checkVip records a membership it hasn't seen before. The storefront
  // makes it as soon as a buyer is signed in, to show where their VIP stands.
  async getMembership(req, res) {
    try {
      const { db, user, settings } = await loadBuyerContext(this.dbHelpers, req.session.userId);
      const groupId = settings.group_id;
      if (!groupId) {
        return res.status(503).json({
          success: false,
          reason: 'group_not_configured',
          error: 'Үйлчилгээ түр хугацаанд боломжгүй байна. Дэмжлэгтэй холбогдоно уу.'
        });
      }
      if (!user) {
        return res.status(404).json({ success: false, error: 'Хэрэглэгч олдсонгүй.' });
      }

      // A buyer who just pressed "join" on Roblox has a pending request, not a
      // membership. It is accepted now, so the clock starts this minute.
      // The bot takes up their friend request in the same visit.
      const [vip] = await Promise.all([
        checkBuyerVip(db, user, groupId),
        robuxSend.acceptWaitingFriend(db, user.roblox_id)
      ]);

      // The URL is only handed to someone who still needs it: a buyer who is
      // not a member yet and is being asked to join.
      res.json({
        success: true,
        ...describeVip(vip, await hasDeliveredOrder(db, user.id)),
        groupUrl: vip.isMember ? null : `https://www.roblox.com/communities/${groupId}`
      });
    } catch (error) {
      console.error('Get group membership error:', error);
      res.status(502).json({
        success: false,
        error: 'Аккаунтын төлөв шалгаж чадсангүй. Дахин оролдоно уу.'
      });
    }
  }

  // The three named methods the storefront offers, and what each needs.
  //
  //   gamepass  — Энгийн цэнэглэлт
  //   group     — Шууд цэнэглэлт (VIP): always shown, open once Roblox
  //               says the group can pay the account (`status`, group-vip.js)
  //   robuxSend — Админтай холбогдож шууд цэнэглэх (Robux Send): bot sends to
  //               a friend, capped
  //
  // Robux Send's friend check is not done here (it costs a Roblox call per
  // page load); the client asks /robux-send/status when the buyer picks it.
  async describeMethods(req, { db, user, settings }) {
    const groupId = settings.group_id;
    const [enabled, usage, bot, group] = await Promise.all([
      getMethodSwitches(db),
      robuxSend.getUsage(db, user.id),
      new Promise((resolve, reject) => {
        db.getActiveSellerBot((error, row) => (error ? reject(error) : resolve(row)));
      }),
      this.describeGroup(db, user, groupId)
    ]);
    const gamepass = this.describeGamepassAvailability(req, enabled.gamepass);

    return {
      methods: {
        gamepass: { ...gamepass, available: gamepass.available && !gamepass.disabled },
        group,
        robuxSend: {
          available: enabled.robuxSend && Boolean(bot?.cookie) && usage.available >= 10,
          disabled: !enabled.robuxSend,
          maxPerOrder: usage.limits.maxPerOrder,
          buyerRemaining: usage.buyerRemaining,
          orderLimit: usage.available,
          botProfileUrl: robuxSend.botProfileUrl(bot),
          botUsername: bot?.username || null
        }
      }
    };
  }

  async describeGroup(db, user, groupId) {
    if (!groupId) return { visible: false };
    const groupUrl = `https://www.roblox.com/groups/${groupId}`;
    try {
      const [vip, capacity] = await Promise.all([
        checkBuyerVip(db, user, groupId),
        vipCapacity(db, groupId)
      ]);
      return {
        visible: true,
        ...describeVip(vip, await hasDeliveredOrder(db, user.id)),
        // The largest VIP order right now, in the hundreds the messages use;
        // null when unknown. Only someone who could place one is told.
        maxRobux: vip.eligible && capacity !== null ? Math.floor(capacity / 100) * 100 : null,
        groupUrl
      };
    } catch (error) {
      console.error('Group eligibility check failed:', error.message);
      return { visible: true, eligible: false, error: true, status: 'unknown', groupUrl };
    }
  }

  // GET /order/eligibility — which fulfillment routes this buyer can use.
  //
  // `methods` is what the storefront's picker reads. `route` is the old
  // single-route answer, kept for anything that still reads it: group when
  // Шуурхай is open, otherwise Robux Send if possible, otherwise gamepass.
  async getFulfillmentRoute(req, res) {
    try {
      const context = await loadBuyerContext(this.dbHelpers, req.session.userId);
      if (!context.user) {
        return res.status(404).json({ success: false, error: 'Хэрэглэгч олдсонгүй.' });
      }

      // The homepage and /app make this call for every signed-in buyer, so it is
      // also where the bot takes up a friend request they have sent it.
      const [{ methods }] = await Promise.all([
        this.describeMethods(req, context),
        robuxSend.acceptWaitingFriend(context.db, context.user.roblox_id)
      ]);
      const route = methods.group.visible && methods.group.eligible
        ? 'group'
        : methods.robuxSend.available
          ? 'robux_send'
          : await fallbackRoute(context.db);

      res.json({
        success: true,
        route,
        methods,
        // Messenger is the help desk now, not a delivery route.
        supportUrl: messengerUrl(),
        messengerUrl: messengerUrl(),
        contactUrl: contactUrl(),
        gamepass: methods.gamepass
      });
    } catch (error) {
      console.error('Get fulfillment route error:', error);
      res.json({
        success: true,
        route: await fallbackRoute(this.dbHelpers),
        methods: null,
        supportUrl: messengerUrl(),
        messengerUrl: messengerUrl(),
        contactUrl: contactUrl(),
        reason: 'eligibility_check_failed'
      });
    }
  }

}

module.exports = GroupController;

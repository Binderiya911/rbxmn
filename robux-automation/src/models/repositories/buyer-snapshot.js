const { ORDER_STATUS } = require('../../services/order-status');
const { UNSENT_GROUP_ROBUX, UNSENT_GROUP_STATUSES } = require('./unsent-group-robux');

// Everything the storefront's checks read about one buyer, in one statement.
//
// The database is ~165 ms away from the app in production and statements run
// one at a time, so twenty small reads cost over three seconds. Subselects cost
// one trip however many there are. JSON columns: dates arrive as ISO strings.
module.exports = (db) => ({
  getBuyerSnapshot: (userId, settingKeys, callback) => {
    db.get(
      `SELECT
        (SELECT row_to_json(u) FROM users u WHERE u.id = ?) AS user_row,
        (SELECT json_object_agg(key, value) FROM settings
          WHERE key IN (${settingKeys.map(() => '?').join(', ')})) AS settings,
        (SELECT row_to_json(b) FROM (
          SELECT * FROM seller_bots WHERE is_active = TRUE ORDER BY id DESC LIMIT 1) b) AS bot,
        (SELECT row_to_json(m) FROM group_memberships m
          WHERE m.user_id = ? AND m.group_id = (SELECT value FROM settings WHERE key = 'group_id')) AS membership,
        (SELECT row_to_json(p) FROM phone_links p WHERE p.user_id = ?) AS phone,
        (SELECT MIN(COALESCE(completed_at, created_at)) FROM game_passes
          WHERE user_id = ? AND status = ? AND delivery_method <> 'fruit') AS first_completed_at,
        ${UNSENT_GROUP_ROBUX} AS unsent_group_robux`,
      [userId, ...settingKeys, userId, userId, userId, ORDER_STATUS.COMPLETED, ...UNSENT_GROUP_STATUSES],
      callback
    );
  }
});

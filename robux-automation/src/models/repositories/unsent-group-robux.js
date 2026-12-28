const { ORDER_STATUS } = require('../../services/order-status');

// Paid for, not sent. One expression, shared by the buyer snapshot and the
// standalone read, so the two can never count differently.
const UNSENT_GROUP_STATUSES = [
  ORDER_STATUS.PAYMENT_SUBMITTED,
  ORDER_STATUS.UNDER_REVIEW,
  ORDER_STATUS.PAYMENT_APPROVED,
  ORDER_STATUS.FULFILLMENT_PENDING
];

const UNSENT_GROUP_ROBUX = `(SELECT COALESCE(SUM(COALESCE(delivered_robux, price, 0)), 0) FROM game_passes
          WHERE delivery_method = 'group' AND status IN (${UNSENT_GROUP_STATUSES.map(() => '?').join(', ')}))`;

module.exports = { UNSENT_GROUP_ROBUX, UNSENT_GROUP_STATUSES };

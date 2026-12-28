// A request pauses fulfillment. No endpoint here initiates a bank transfer.
const { promisify } = require('node:util');
const { requireAuth } = require('./guards');
const { noStore, writeLimiter } = require('../middleware/anti-scraping');
const orders = require('../services/orders');
const { ORDER_STATUS: S, assertTransition } = require('../services/order-status');

function reject(status, message) {
  throw Object.assign(new Error(message), { refundStatus: status });
}

const changed = () => reject(409, 'Захиалгын төлөв өөрчлөгдсөн байна. Төлөвөө шинэчилж шалгана уу.');

async function update(tx, req, action) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) reject(400, 'Захиалгын дугаар буруу байна.');
  const buyer = action === 'request';
  const actor = buyer ? req.session.userId : req.session.adminId;
  const order = await orders.getOrder(tx, id);
  if (!order || (buyer && order.user_id !== actor)) reject(404, 'Захиалга олдсонгүй.');
  const method = order.delivery_method;
  if (!['gamepass','robux_send'].includes(method) || !(order.amount_mnt > 0) ||
      !/^RBX-/.test(order.payment_reference || '')) changed();
  const now = new Date().toISOString();
  const changes = {};
  let next, proof;
  switch (action) {
    case 'request':
    case 'account_issue':
      if (method !== (buyer ? 'gamepass' : 'robux_send') ||
          ![S.PAYMENT_APPROVED, S.FULFILLMENT_PENDING].includes(order.status)) changed();
      next = S.REFUND_REQUESTED;
      changes.refund_requested_at = now;
      break;
    case 'begin':
      if (order.status !== S.REFUND_REQUESTED) changed();
      next = S.REFUND_PROCESSING;
      changes.refund_admin_id = actor;
      break;
    case 'delivered':
    case 'refunded':
      proof = String(req.body.proof || '').trim();
      if (!/^[a-zA-Z0-9_.:/-]{4,100}$/.test(proof))
        reject(400, 'Гүйлгээний дугаарыг оруулна уу. Нууц мэдээлэл бүү оруулаарай.');
      if (action === 'delivered') {
        // Only for a previously completed external delivery discovered during review.
        if (order.status !== S.REFUND_REQUESTED) changed();
        next = S.COMPLETED;
        changes.completed_at = now;
        changes.fulfillment_error = null;
      } else {
        if (order.status !== S.REFUND_PROCESSING || order.refund_admin_id !== actor)
          reject(409, 'Буцаалтыг эхлүүлсэн ажилтан шилжүүлгээ баталгаажуулна.');
        next = S.REFUNDED;
        changes.refunded_at = now;
      }
      break;
    default: reject(400, 'Үйлдэл буруу байна.');
  }
  assertTransition(order.status, next);
  // Competes with claimForFulfillment on the same locked status. A stale
  // page, concurrent operator or duplicate submission cannot win twice.
  if (!await orders.transition(tx, id, [order.status], next, changes)) changed();
  if (next === S.COMPLETED) await promisify(tx.creditReferralEarning)(id);
  if (next === S.REFUNDED) await promisify(tx.reverseReferralEarning)(id);
  await promisify(tx.appendAuditLog)({
    actorType: buyer ? 'user' : 'admin', actorId: actor,
    actorName: buyer ? req.session.username : req.session.adminUsername,
    action: 'refund.' + action, entityType: 'order', entityId: id,
    details: { method, amountMnt: order.amount_mnt, from: order.status, to: next, proof }
  });
  return { success:true, status:next };
}

module.exports = function registerRefunds(app, controllers, { dbHelpers, requireAdminAuth }) {
  const handle = buyer => async (req,res) => {
    if (!req.is('application/json') || req.body?.confirmed !== true ||
        (req.get('sec-fetch-site') && req.get('sec-fetch-site') !== 'same-origin'))
      return res.status(400).json({success:false,error:'Үйлдлээ баталгаажуулна уу.'});
    try {
      const action = buyer ? 'request' : req.body.action;
      if (!buyer && !['begin','delivered','refunded','account_issue'].includes(action))
        reject(400, 'Үйлдэл буруу байна.');
      const result = await dbHelpers.withPaymentTransaction(tx => update(tx,req,action));
      res.json(result);
    } catch (error) {
      if (!error.refundStatus) console.error('Refund status change failed:',error.code);
      res.status(error.refundStatus || 500).json({success:false,error:error.refundStatus ?
        error.message : 'Буцаалтын төлөв шинэчлэгдсэнгүй. Төлөвөө дахин шалгана уу.'});
    }
  };
  app.post('/orders/:id/refund', writeLimiter, requireAuth, noStore, handle(true));
  app.post('/admin/orders/:id/refund', writeLimiter, requireAdminAuth, noStore, handle(false));
};

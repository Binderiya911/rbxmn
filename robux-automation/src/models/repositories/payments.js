// Gateway confirmations. The UNIQUE index behind claimPayment is what makes a
// replayed webhook harmless.
module.exports = (db) => ({
  reserveWireCheckout: (order, callback) => {
    db.get(`INSERT INTO wire_checkouts
        (payment_reference, entity_type, entity_id, owner_id, amount_mnt, return_url, retry_key)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (payment_reference) WHERE canceled_at IS NULL
      DO UPDATE SET payment_reference = EXCLUDED.payment_reference
      RETURNING *`, [order.reference, order.entityType, order.entityId, order.ownerId,
      order.amountMnt, order.returnUrl, order.retryKey], callback);
  },

  saveWireIntent: (id, intent, callback) => db.get(
    `UPDATE wire_checkouts SET intent_id = ?
      WHERE id = ? AND canceled_at IS NULL AND (intent_id IS NULL OR intent_id = ?) RETURNING *`,
    [intent, id, intent], callback),

  saveWireSession: (id, url, callback) => db.get(
    `UPDATE wire_checkouts SET checkout_url = ?
      WHERE id = ? AND canceled_at IS NULL AND (checkout_url IS NULL OR checkout_url = ?) RETURNING *`,
    [url, id, url], callback),

  cancelWireCheckout: (intent, callback) => db.run(
    'UPDATE wire_checkouts SET canceled_at = CURRENT_TIMESTAMP WHERE intent_id = ? AND canceled_at IS NULL',
    [intent], callback),

  findOpenWireCheckout: (reference, callback) => db.get(
    'SELECT * FROM wire_checkouts WHERE payment_reference = ? AND canceled_at IS NULL', [reference], callback),

  // Money seen against this reference, whether or not it could be applied.
  hasPaymentFor: (reference, callback) => db.get(
    'SELECT 1 AS found FROM payments WHERE payment_reference = ? LIMIT 1', [reference],
    (error, row) => callback(error, Boolean(row))),

  findWireCheckout: (intent, callback) => db.get(
    'SELECT * FROM wire_checkouts WHERE intent_id = ?', [intent], callback),

  // Claims a provider transaction id. Winning the INSERT is what grants the
  // right to approve an order; losing it means this confirmation has already
  // been handled and the caller must stop rather than approve again.
  //
  // Deliberately shaped like claimForFulfillment: claim first, act second.
  claimPayment: (payment, callback) => {
    const sql = `INSERT INTO payments
      (provider, provider_payment_id, payment_reference, amount_mnt, entity_type, entity_id, outcome, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (provider, provider_payment_id) DO NOTHING RETURNING id`;
    db.run(sql, [
      payment.provider,
      payment.providerPaymentId,
      payment.paymentReference || null,
      payment.amountMnt ?? null,
      payment.entityType || null,
      payment.entityId ?? null,
      payment.outcome,
      payment.reason || null
    ], function(err) {
      if (err) return callback(err, null);
      // Avoid aborting the enclosing Postgres transaction on an expected retry.
      if (this.lastID == null) return callback(null, { duplicate: true });
      callback(null, { duplicate: false, id: this.lastID });
    });
  },

  // Records what became of a claimed payment once the order was actually
  // moved (or refused). The claim row already exists; this fills in the verdict.
  updatePaymentOutcome: (id, outcome, reason, callback) => {
    db.run(
      `UPDATE payments SET outcome = ?, reason = ? WHERE id = ?`,
      [outcome, reason || null, id],
      function(err) { callback(err, err ? null : { changes: this.changes }); }
    );
  },

  getPayments: (limit, callback) => {
    db.all(
      `SELECT * FROM payments ORDER BY created_at DESC, id DESC LIMIT ?`,
      [Number(limit) || 100],
      callback
    );
  },

  // Finds whatever a payment reference belongs to. Checked across both tables
  // because an order and a gift card draw from the same reference namespace.
  findByPaymentReference: (reference, callback) => {
    db.get(
      `SELECT id, user_id AS owner_id, amount_mnt, status, 'order' AS entity_type
         FROM game_passes WHERE payment_reference = ?
       UNION ALL
       SELECT id, purchaser_user_id AS owner_id, price_mnt AS amount_mnt, status, 'gift_card' AS entity_type
         FROM gift_cards WHERE payment_reference = ?`,
      [reference, reference],
      callback
    );
  },
});

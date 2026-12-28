# Wire QPay on RBX.mn

## Local review

Run npm run build:web and node tests/wire-checkout-test.js to exercise top-ups, gift cards and vendor orders with simulated Wire responses.

## Deployment checklist

1. Confirm product eligibility for top-ups and gift codes with the provider. Check the business, settlement account and active QPay connector in [RBX.MN on Wire](https://app.wire.mn/project/connectors/qpay). The code requests operator ID `qpay` only. Verify the identifier and HTTPS return domain before enabling live traffic.
2. Deploy the server, storefront and database migration together. The Vercel build runs `npm run migrate`. The new `wire_checkouts` table binds each intent to its payment reference, buyer, amount and order or card. Keep `PAYMENT_PROVIDER=bonum` during setup so new orders continue using the existing provider. Keep existing credentials for outstanding invoices.
3. Create a [project API key](https://app.wire.mn/project/keys) at deployment. Store it as `WIRE_API_KEY` in the server's secret settings. [Wire authentication](https://docs.wire.mn/en/docs/concepts/authentication) is live only. Never put keys into client builds, URLs, logs or Git. Set `PUBLIC_BASE_URL=https://rbx.mn` if that is the canonical storefront domain.
4. In [Wire Webhook](https://app.wire.mn/project/webhooks), register `https://rbx.mn/payments/wire/webhook` for `payment_intent.succeeded`. Wire supports one active endpoint per project. Check for existing consumers first. Save the one-time signing secret as `WIRE_WEBHOOK_SECRET` on the server. Deploy the settings. Configure ingress for the callback path using the current source IP in the [Wire webhook guide](https://docs.wire.mn/en/docs/guides/webhooks). Preserve the request body byte for byte and the WirePayment-Signature header.
5. Use Verify in Wire. A signed endpoint.verification ping should return 200, even with Bonum still selected. Verify the endpoint is enabled and verified. Keep the server clock synchronized. The handler rejects signatures outside five minutes.
6. Set `PAYMENT_PROVIDER=wire` and redeploy when ready. Confirm `GET /payments/methods` reports provider wire and available true. Missing Wire configuration disables new checkout. There is no automatic provider switch.
7. At launch, verify a separately authorized payment end to end, including the bank handoff, callback receipt, exact MNT amount, one payment ledger row, fulfillment status and settlement in Wire. Never use a browser redirect as proof of payment.

## Operation

The [hosted checkout](https://docs.wire.mn/en/docs/guides/hosted-checkout) handles QR codes and bank links. The server uses distinct stable [idempotency keys](https://docs.wire.mn/en/docs/concepts/idempotency) for the intent and checkout session. Reopening a pending checkout checks the intent with Wire. Only a confirmed cancellation allows a replacement. Success and cancellation both return to the corresponding storefront page. Approval requires a signed success event matching the stored intent, order, buyer and amount.

If a buyer was debited but the order is still pending, compare the payment reference and intent in Wire and wire_checkouts. Check webhook delivery logs and server warnings. Recover the original delivery through Wire support if necessary. Do not ask the customer to pay again. Refunds and disputes remain manual. This integration does not initiate refunds or reverse delivered items.

To switch back, pause new checkouts and reconcile outstanding invoices before selecting Bonum. Keep both callback routes and their secrets available for late payments. Avoid issuing a second payable invoice on another gateway for the same purchase.

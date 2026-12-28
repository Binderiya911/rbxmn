# RBX.mn checkout and customer support

## Proposed page reply after release

> Robux авах бол [багцаа сонгоод](https://rbx.mn/#checkout) Robux хүлээн авах Roblox аккаунтаараа нэвтэрнэ үү. Төлөхийн өмнө @нэр, Robux болон үнийн дүнгээ шалгаарай. Төлбөрийн хуудсаас банкны апп, QPay эсвэл картаа сонгоно.
>
> [Миний захиалга](https://rbx.mn/app#orders) хэсгээс төлбөр, хүргэлтээ шалгаарай. Мөнгө суутгагдсан бол дахин төлөх хэрэггүй. Game Pass зарагдсаны дараа Robux [Pending](https://www.roblox.com/transactions) хэсэгт ойролцоогоор 5 хоног хүлээгдэнэ.
>
> Анхны цэнэглэлт дууссанаас хойш 14 хоног өнгөрч, группт 14 хоног гишүүн болсон бол VIP шууд цэнэглэлт нээгдэнэ. Админд бичих шаардлагагүй. Өөр аккаунт цэнэглэх бол «Өөр аккаунт цэнэглэх» дээр дараарай. Аккаунт бүрийн VIP эрх тусдаа.

If someone selected Robux Send, direct them to the instructions on the paid order. For payment problems ask for the order code, then check the merchant record before suggesting another payment. Never request a password or a one-time code.

## Delivery timing

The five days are the shop's estimate from the recorded Game Pass sale. [Roblox describes the pending period and transaction history](https://en.help.roblox.com/hc/en-us/articles/203314040-Experience-Passes) without guaranteeing a specific release date. Group membership duration defaults to 14 days and can be configured separately. The first completed purchase and group membership clocks run independently. A customer joining the group late will wait longer.

## Payment recommendation

Keep Bonum for this release. The existing integration already provides hosted payment, callback verification and order matching. The reported questions involve the recipient, timing and order status, which the store controls regardless of gateway.

[Wire hosted checkout](https://docs.wire.mn/docs/guides/hosted-checkout) offers QR codes, bank app links and automatic expiry of unpaid sessions. Consider a sandbox pilot if buyers still abandon the bank handoff. Keep the account review and tie one Wire PaymentIntent to one internal order. Use [idempotency keys](https://docs.wire.mn/docs/concepts/idempotency) for retries. Verify [signed webhooks](https://docs.wire.mn/docs/guides/webhooks), amount, currency and order identity before issuing a single fulfilment. Treat a browser return as a reason to refresh status. Avoid generic shared payment links for repeat buyers switching Roblox accounts.

Compare completion rate, time from bank payment to confirmation, duplicate attempts and support messages per 100 orders. Confirm fees, merchant eligibility, settlement, refund support and payment methods with both providers before switching. No Wire credentials or live transfers were used.

## Local review

- Open [checkout](http://localhost:3000/#checkout), select a package, proceed to review, change accounts and check that the new @name appears with an unchecked box.
- Open [rewards](http://localhost:3000/arcade). All four games are closed by default. The server requires `ARCADE_GAMES_ENABLED=1` to allow play.
- The real checkout needs configured credentials. The existing Game Pass route requires `GAMEPASS_ROUTE_ENABLED=1`.

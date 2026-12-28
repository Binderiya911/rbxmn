# Arcade and vendor operations

The game lobby lives at `/arcade`. The shop, vendor dashboard and staff queue use `#shop`, `#vendor` and `#manage` on that page. The storefront and account header both link to the arcade.

## Run locally

Install the locked dependencies with `npm ci`, then run `npm run build:web` and `npm start` from `robux-automation`. Use a development environment with no real credentials or database. The site serves the compiled files from `public/dist`. Chrome, Firefox or Safari with WebGL 2 is required to play. Three.js loads when a game opens.

For a disposable preview with a local account, use the following PowerShell commands in a checkout with no `config/.env` and no production variables.

```powershell
node -e "require('./src/app').listen(3078,'127.0.0.1')"
```

Open [the local arcade](http://127.0.0.1:3078/arcade). PGlite is in memory unless you set PGLITE_PATH. A restart clears in-memory state.

## Wave one

| Game | How to win | Desktop controls |
| --- | --- | --- |
| Neon Outpost | Defend against 15 robots in three waves. Leave the red lane before the beam fires. | Mouse or touch to fire, A/D to strafe, R to reload |
| Crystal Tycoon | Reach level 2 in each upgrade and buy the rocket for 1,200 factory coins. | Space to mine, 1–3 to upgrade, 4 to launch |
| Skyline Brawl | Beat both opponents. Block a telegraphed hit, then counter during the stun. | A/D to move, J to jab, K for a heavy punch, L to guard |
| Turbo Coast | Beat three bots over two laps of [Breakwater](turbo-coast.md) within 120 seconds. | Auto throttle, A/D or arrows to steer, S or down to brake and drift, Space for nitro |

All four have on-screen controls. Factory coins last one round and cannot be spent in the points shop.

## Points and fulfillment

- The public seven-day track awards 10, 15, 20, 25, 30, 40 and 50 points respectively. Days 1, 3 and 5 include one spin ticket and day 7 includes two. The first claim anchors a seven-day window, with one sequential gift available per day at midnight in Ulaanbaatar. Missed days reduce the total available that week. The window always resets at the seventh midnight. Guests see a preview as if starting today. Only pressing the glowing card prompts a guest to sign in, then resumes the claim on successful return.
- Each completed seven-day set increases future daily awards by five points. Every second completed set adds another ticket to day seven. Both bonuses stop growing after eight completed sets. Tickets and unused coupons carry over.
- Days four and seven grant single-use 20% and 40% coupons respectively. Select one when buying an unowned arcade theme. The server rounds the discounted points cost up and spends the coupon in the same transaction. These discounts apply only to theme purchases. Each game's first daily win pays 15 points. Guest sessions are practice. In Turbo Coast, only ranked wins qualify. Additional ranked races change rating only. Other games switch to practice after a win.
- Each spin spends one free ticket. Each of 50 distinct sectors has a 2% chance. The standard prizes are 5 through 48 points, plus 50, 55, 60, 70, 80 and 100 points. The server selects the prize and records the result once per request UUID. The wheel info panel displays the current prize pool and recent spins. Development login on PGlite uses a simulated 10 Robux sector with no fulfillment. Normal deployments award only points by default.
- Only after authorization for this specific promotion, both `REWARDS_ROBUX_ENABLED=1` and `REWARDS_WHEEL_ROBUX_ENABLED=1` switch the 100-point sector to a 10 Robux prize submitted for manual review. Live spins require a linked phone and no open request. Refunding a wheel prize restores its ticket. No ticket purchases are available.
- Opening a new scored round replaces that user's previous attempt. The server binds an expiring seed and token to the account, simulates the submitted inputs at 30 Hz, checks elapsed time and consumes the round. Wallet changes and ledger inserts commit together. Replay validation cannot distinguish a skilled human from a bot generating valid inputs. Review abnormal accounts and aggregate exposure before enabling valuable rewards.
- The shop sells permanent arcade themes. All prices and awards are in `src/services/rewards.js`. The provisional exchange rate is 100 points per Robux with 10, 25 and 50 Robux options.
- `REWARDS_ROBUX_ENABLED` defaults to off. Keep it off without an approved distribution method under [Roblox Terms of Use, section 5.1](https://en.help.roblox.com/hc/en-us/articles/115004647846-Roblox-Terms-of-Use). Enabling it only opens a manual request queue. No Robux transfer is initiated by this feature.
- Requests require a linked phone and reserve the full cost immediately. Each account may have one open request. In the admin dashboard open **Оноо ба борлуулагч**, then **Хариуцах** to take responsibility for an order. Check the stable Roblox ID and prior fulfillment before delivery. Only the assigned admin may record a unique fulfillment reference or return the points once. Resolve outstanding orders before removing an admin.
- Vendors sign in with Roblox and apply under **Борлуулагч**. The site owner can grant or withdraw access in the same admin queue. Vendors use existing gift card pricing and phone linkage. The vendor inventory includes their own storefront cards. Creation gives a price for review. Payment uses Bonum and returns to the vendor page. Share the activated code with the recipient for use at `/app#gift`. Removing vendor dashboard access leaves existing customer purchases intact.
- Before deployment run `npm test` and `npm run build:web`. The standard Vercel build also runs `npm run migrate`. For other hosting apply that migration against the intended database before enabling the new routes. Verify the payment provider configuration, distribution authorization and costs separately before launch.

# Turbo Coast • Breakwater

## The pitch

Build a battered rally coupe, throw it sideways around a lighthouse and spend the boost you earned on the way out. The finish is visible across the water. A driver who saved a full tank can still win on the last straight.

The old race was two laps around an ellipse, dodging 16 markers while three cars move at fixed speeds. The redesign keeps the Turbo Coast name, arcade account and server-checked inputs. The first release should prove a single excellent course against challenging computer drivers before opening a live queue.

### Play the local build

Follow [the arcade setup](arcade.md#run-locally), then [open the garage](http://127.0.0.1:3078/arcade?game=rally). Дасгал is assisted practice, Хүнд is hard practice and Үнэлгээтэй starts a ranked race. Practice works as a guest. The throttle is automatic. A/D or left/right steer, S or down brakes, Shift engages a sharper handbrake drift and V changes the chase distance. Space uses a 40% burst of nitro. On a phone, hold a steering button with one thumb and drift or boost with the other.

The local build has one 1.215 km circuit, two laps, eight chassis and three computer drivers. Each car has its own paint choice stored on this device. The garage lets you test an unowned vehicle for free. Sign in to buy it with shop points. A purchase automatically switches to that car. A second click confirms a new purchase, and changing between owned cars is free. The server keeps four independent upgrade slots on each model.

Ranked racing locks the installed parts at the start. Rating starts at 1,000. Starting deducts 5 and a verified first place returns 20 for a net gain of 15. Quitting, timing out, losing a connection or failing verification leaves the 5-point deduction in place. Starting another scored game replaces the existing run. Practice always leaves rating alone.

### Build the circuit

The editable scene is [Breakwater.blend](../assets/coast/Breakwater.blend). [The generator](../scripts/coast/build.py) is authoritative. Rebuilding overwrites manual edits to the scene. Run from the repository root with Blender 5.1 on the path.

```sh
blender -b --factory-startup --python-exit-code 1 --python scripts/coast/build.py
npm run build:web
node tests/rewards-test.js
```

Ship the glTF, binary and textures under `public/coast` together. Rebuild the web client and restart the Node preview after regenerating the shared centerline. [The race model](../src/services/coast.mjs) runs at 30 ticks per second, tracking speed, lateral movement, grade, road surface, draft, nitro, contact and barriers along the centerline. [The renderer](../web/arcade/coast-view.js) interpolates motion between ticks and poses the body and wheels. The handling is arcade physics. The car stays on the course and cannot roll over or roam freely. The glTF materials use procedural textures for asphalt, enamel and rock.

### Menu and HUD design

Уралдах opens the race selector. Гараж selects and buys cars, Тохиргоо opens the parts bench, Өнгө changes your paint and Удирдлага shows driving controls. Use the arrow keys, Enter, Tab and Escape or tap the option you want. The garage uses a low front camera at the start and a raised three-quarter view when previewing hardware.

- [OpenAI Game UI Frontend](https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/game-ui-frontend/SKILL.md) and [Three WebGL Game](https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/three-webgl-game/SKILL.md) informed the separation between the live 3D scene and the responsive Svelte instruments. Only the current menu level is shown.
- [RocketBrush's HUD overview](https://rocketbrush.com/blog/designing-practical-and-pretty-hud-in-video-games) informed the choice of rank, lap and course on the left, speed and segmented nitro on the right. The next-turn indicator appears briefly on tight bends.
- [Xbox navigation guidance](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/112) and [Game Accessibility Guidelines on touch controls](https://gameaccessibilityguidelines.com/ensure-interactive-elements-virtual-controls-are-large-and-well-spaced-particularly-on-small-or-touch-screens/) informed arrow-key selection, a consistent back control and separate thumb zones. Check all menus in portrait and short landscape during device testing.

### Lighting and materials

[Surfaces](../scripts/coast/surfaces.py) builds albedo, tangent-space normal and packed occlusion, roughness and metallic maps for asphalt, painted panels, hardware and rock. The mesh stores a second layer of ambient occlusion sampled with hemisphere rays against the Blender geometry. Each chassis has a racing number. The three bots draw different bodies from the seven alternatives using the race seed. A cubemap captured on each scene change supplies reflections. A [postprocessing pass](../web/arcade/coast-light.js) extracts highlights, blurs them horizontally and vertically, then composites bloom and tone maps the frame. Touch devices use reduced-resolution reflections, shadows and bloom.

[The paddock](../scripts/coast/paddock.py) contains steel beams, shop lights, tire racks and a marked service circle. Its meshes share a glTF with the circuit. The game switches visibility groups when starting the race. Rebuild with all four Python files in the same directory. Blender requires no additional packages.

### What the research supports

| Observation | Design decision |
|---|---|
| The German [KIM 2024 survey, p. 61](https://mpfs.de/app/uploads/2025/05/KIM-Studie-2024.pdf#page=61) asked 884 digital game players aged 6–13 to name up to three favorites. Mario Kart appeared in 8% of answers and Roblox in 9%. | Test accessible racing with the site's audience. These figures describe a German sample. They do not tell us whether Mongolian children want difficult racing or point losses. |
| [Nintendo's beginner guide](https://www.nintendo.com/jp/ichikara/aabpa/index_en.html) separates steering assistance and auto-acceleration from learning advanced drifting. [Asphalt](https://asphaltlegends.com/) emphasizes timed boosts and building a garage. | Start a guest with auto-throttle and edge assistance. Teach one speed trick at a time. A good drift should visibly charge the next boost. |
| [Drive World on Roblox](https://www.roblox.com/games/10704789056/Drive-World) combines racing, tuning and visual kits. [EA's customization showcase](https://forums.ea.com/discussions/need-for-speed-unbound-discussion-en/under-the-hood-show-up-and-show-off/9398276) puts expression at the center of car ownership. | Let a player see a part on the car before buying. Keep distinctive silhouettes readable from the driver's usual rear view. |

The first playtest should include beginners and experienced players on both touch and keyboard, with guardian consent for children. Offer a free practice run, no chat and no purchases. Observe whether players find steering without prompting, recover after a wall touch, choose a part for a specific reason, and voluntarily race again. Ask what felt unfair after a loss. Separate inability to read a control from difficulty beating rivals.

## Art board

Use the references for proportions and engineering details. Build original bodies, liveries, names, sounds and courses. Keep the salvage aesthetic playful with patched metal, exposed tubing, sun-faded paint and class-specific wheels. No guns, violence, licensed cars or film replicas.

| Design | Reference | What to build |
|---|---|---|
| **Kestrel 07** • first build | [Pinterest • Desert Warrior](https://www.pinterest.com/pin/779193173011242374/) and [lifted car board](https://www.pinterest.com/edbobgeorge/mad-max-car/) | A wide coupe, short raised tail, deep arches, fat tires, bumper cage and roof lamps. A contrasting twin stripe and split brake lights help a child pick their car out of a pack. |
| **Lynx R4** • 30 | [WRC • GR Yaris](https://www.wrc.com/en/misc/toyota-gr-yaris-rally1) | A short, fast-steering hatch with an intercooler and roof wing. |
| **Storm RS** • 60 | [Goodwood • rally icons](https://www.goodwood.com/grr/road/news/the-10-best-road-going-rally-cars-of-all-time/) | Nineties rally sedan with a scoop, gold alloys and a tall optional wing. Strong starts. |
| **Nomad XR** • 45 | [Mitsubishi • Dakar history](https://www.mitsubishi-motors.com/en/brand/motorsports/dakar/index.html) | Short raid SUV with swing-away spare, roof gear and a strong gravel setup. |
| **Mesa 86** • 65 | [Ford • Bronco Heritage](https://www.ford.com/suvs/bronco/models/heritage-edition/) | Contrasting hardtop, round lenses and cargo basket. Stable on loose ground. |
| **Rebel 68** • 80 | [Popular Mechanics • movie cars](https://www.popularmechanics.com/cars/g625/top-10-movie-cars-of-all-time/) | Long fastback, four headlamps, a short rear deck and optional blower. Long drifts, highest straight-line speed. |
| **Jackal TT** • 95 | [Ford • Raptor](https://www.ford.com/raptor/) | Desert truck with a tubular bed cage, twin spares and reinforced suspension. Fastest on the shoulder. |
| **Atlas T4** • 110 | [Goodwood • Dakar trucks](https://www.goodwood.com/grr/event-coverage/festival-of-speed/inside-an-11500hp-dakar-truck/) | Tall cab-over silhouette with cooling vents, sun visor and heavy tires. Retains more speed after wall contact. |

These are design references drawn from competition histories, editorial lists and manufacturer specifications. Prices are tuning choices for this course. No brands, film characters or licensed game meshes are used. See the [catalogue](../src/services/coast-fleet.mjs) for per-model physics and the [vehicle builder](../scripts/coast/fleet.py) for bodywork and attachments.

### Wheel proportions

The outside tire diameter sets the wheel center height, arch opening and the angular speed at a given road speed. A 225/40 R18 tire works out to 637.2 mm from 457.2 mm of rim plus 180 mm of sidewall. The Lynx uses 638 mm based on [Toyota's technical sheet](https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240621-GR-Yaris-Tech-Specs-2.pdf#page=2). The Rebel uses 700 mm, close to a 275/40 R19 on [Ford's Mustang](https://media.ford.com/content/dam/fordmedia/North%20America/US/product/2023/mustang/2023-mustang-specs-final.pdf#page=4). Other outer diameters in mm are 720 for Kestrel, 660 for Storm, 804 for Nomad, 862 for Mesa, 940 for Jackal and 1,140 for Atlas. Upgraded tires change width and the vehicle-specific road response while retaining the calibrated diameter.

### Race presentation and controls

| Public design reference | Turbo Coast implementation |
|---|---|
| [Blur PC manual, controls and event scoring](https://cdn.cloudflare.steamstatic.com/steam/apps/42640/manuals/Blur_PC_Manual.pdf?t=1447353061) | Separate handbrake and brake inputs. Link drafting, drifting and boosting within three seconds. Contact with a barrier breaks the chain. The three-action target and best chain appear in the recap. |
| [Forza Horizon 5 accessibility and driving assists](https://support.forza.net/hc/en-us/articles/46523995129747-Forza-Horizon-5-Accessibility-Support) | Beginner steering assistance, optional wider chase view, automatic acceleration and reduced camera movement. Standard controller mapping uses the left stick, A to boost, B for the handbrake and left trigger for braking. |
| [Codemasters on DIRT 5's event atmosphere and customization](https://blog.playstation.com/?p=224261) | The event opens with a skippable camera sweep, opponent and car lineup, race goal and three starting lights. The finish camera follows the player into standings, two lap splits, fastest speed, drift time, boost count, personal best, verified points and optional credits. |

Best times are stored locally by vehicle and difficulty. Combos and personal records have no wallet value. The ranked simulation uses the server's vehicle and part snapshot. An input trace records button changes and quantized steering. Camera switches and post-race presentation only affect rendering.

The local low-poly-from-reference guide in Documents/Roblox is a still-image guide. Apply its wheel-based proportions, credible attachment joints and thumbnail checks. For moving wheels, increase rim segments to avoid a hopping silhouette. Make the textured geometry in Blender and export to glTF. Use consistent meters, four wheel pivots, a separate sprung body, removable kits and named paint surfaces. Keep ground shading, rubber and body paint distinct. The track center, elevations and collision limits must come from the same source as the road mesh.

## Race design

1. Open in a garage. Guests drive immediately. Picking a paint or attachment previews it and shows its effect, point cost and owned status.
2. Start with four cars. Take a wide harbor bend, climb the headland, pass the beacon and cut back through a container yard. Contrast the surfaces with painted curbs, chevrons and a clear timing gantry. Favor a clean exit over holding boost into every turn.
3. Drift with steering and the brake. Let go before the car slides into the shoulder. Draft behind a rival, pull out and boost. Let barriers scrub speed without turning the car upside down. Show rank, laps, speed and boost at a glance.
4. Display the finish, result and exact balance changes. Allow a free rematch with a fresh field. Keep an accessible practice option even at zero points.

Touch should work in either orientation with independent held steering and action buttons, big thumb targets and cancellation on interruption. On desktop support arrows or WASD, braking with S or down, and Space for boost. Respect reduced motion for camera shake and flashes. Use visual feedback even with sound muted.

### Difficulty

Echo uses the handling slot, Kite uses the tire slot and Bolt uses the power slot. Their effects depend on the drawn chassis. Each chooses a line, anticipates corners, tries to pass and boosts at a different charge threshold. Vary decisions by seed. Rivals must share track limits, cornering costs, acceleration and boost rules with the player. Avoid teleporting catch-up and hidden last-lap speed bonuses. Start beginners in practice. Tune hard bots against recorded clean racing lines. A clean stock car must be able to win.

### Economy and stakes

Keep a clear boundary between **shop points**, which can buy permanent modifications and have a possible Robux redemption path, and **race rating**, which only measures competitive results. Never let a child put up redeemable balances or lose a purchased vehicle. No top-ups, cash-out, trading or unlocks tied to rating. The [Roblox Terms, section 5.1](https://en.help.roblox.com/hc/en-us/articles/115004647846-Roblox-Terms-of-Use) restrict uses of Robux outside its services. Do not treat this as authorization for a third-party payout.

- Racing is free. Preserve the first verified win of the day at +15 shop points. Server prices are final. Buy once, equip freely and offer a trial before checkout.
- Competitive target for four drivers is +15 rating for the winner, −5 each for the rest. A bot's score has no wallet. In live play, four equal entrants at 1,000 would finish at 1,015 / 995 / 995 / 995. Ties split the combined place adjustment. Display the change before the start. Do not allow players to set stakes, pick a recipient or convert rating.
- A dropped connection must never burn a shop balance. No ranked points in guest practice. Never trust a client finish time, position, upgrade price or opponent identity.

## Production sequence and release checks

| Stage | Exit condition |
|---|---|
| 1 • Handling | One repeatable course with elevation. Demonstrate a clean stock win, a slower wall ride, a drift that feeds boost and a measurable penalty for leaving the road. Verify replays on the server. |
| 2 • Art and garage | Inspect all wheels and kit mounts in Blender and in motion. Preview paint, lamps and handling changes. Test an insufficient balance and simultaneous purchases. Reload to confirm ownership. |
| 3 • Phone pass | Test low-end Android Chrome and iOS Safari in both orientations. Target 30 fps on phones, 60 on desktop. Limit pixel ratio and draw calls before simplifying the road. Test simultaneous touches, rotation, focus loss, a slow network and reduced motion. Browser emulation alone cannot certify this gate. |
| 4 • Playtest and tune | Look for at least 8 of 10 beginners finishing practice unaided by the second run. Hard difficulty should require deliberate boosting and a good line. Test whether players can explain the two point types. Record anonymous aggregates only. |
| 5 • Live racing | Start with verified personal ghosts. Later use a separate long-running room server, four authenticated entrants, server ticks, input sequence numbers, interpolation and reconnect grace. Lock loadouts and settle a match once by unique race ID. Void server failures and separate private races from rating. Keep bots available instantly. |

Do not launch a live lobby from the existing HTTP round endpoints. They verify one player's input history after a run. They cannot arbitrate four interacting clients in real time. Tests should include crossing at the same tick, a stale build, duplicate delivery, dropped input and a missing finish. Track shortcuts, additional bodies, live rooms and seasonal competitions can follow once the first course passes the device and player tests.

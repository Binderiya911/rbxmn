// Whether a buyer's experience can carry a Game Pass that we are able to buy.
//
// The bot has to be able to enter the game — because it is public, or because
// the owner made the bot an early tester — and the game has to be rated 16+
// (public confirmed by hand 2026-11-18, private with a tester 2026-12-28).
//
// A game released through Manage audience is 16+ ("Content May Vary") by
// itself. Filling in the long content rating questionnaire replaces that with
// a rating of its own, and Roblox then reports no minimum age — so buyers are
// told to leave it alone (public/game-guide.html).
// The buyer sets both on Creator Dashboard and we verify here, from Roblox,
// every time. services/game-setup.js words what is missing.
//
// That verification is the gate, not the storefront's checklist. A pass created
// on a closed or under-rated experience is a paid order nobody can deliver,
// so createGamePass refuses until this says ready — and refuses when it cannot
// tell (Roblox down, unexpected answer), because guessing "ready" costs money.

const DEFAULT_MIN_AGE = 16;

// Read per call, like the route flag in gamepass-route.js.
function requiredMinimumAge() {
  const configured = Number(process.env.GAMEPASS_MIN_AGE_RATING);
  return Number.isInteger(configured) && configured >= 0 ? configured : DEFAULT_MIN_AGE;
}

// Roblox reports the rating as an enum: AGE_RATING_ALL, AGE_RATING_9_PLUS,
// AGE_RATING_13_PLUS, AGE_RATING_17_PLUS, ... Parsed by shape rather than a
// fixed table so a new bracket (16+, 18+) is understood without a code change.
// Null means "not rated" — the questionnaire has not been submitted.
function parseAgeRating(value) {
  const text = String(value || '').toUpperCase();
  if (text === 'AGE_RATING_ALL') return 0;
  const match = text.match(/(\d+)_?PLUS/);
  return match ? Number(match[1]) : null;
}

// universe: the raw Open Cloud Universe resource.
// fallbackMinimumAge: the rating from the public game-page endpoint, used
// when the universe resource carries no readable ageRating.
// botCanOpen: whether the bot's own account may enter it.
function evaluateReadiness(universe, { fallbackMinimumAge = null, botCanOpen = false } = {}) {
  const requiredAge = requiredMinimumAge();
  const isPublic = String(universe?.visibility || '').toUpperCase() === 'PUBLIC';
  const parsed = parseAgeRating(universe?.ageRating);
  const minimumAge = parsed !== null ? parsed : fallbackMinimumAge;
  const rated = minimumAge !== null;
  const open = isPublic || botCanOpen === true;
  const ageOk = rated && minimumAge >= requiredAge;

  return {
    displayName: universe?.displayName || null,
    isPublic,
    rated,
    minimumAge,
    requiredAge,
    ageOk,
    missing: [!open && 'access', !ageOk && 'age'].filter(Boolean),
    ready: open && ageOk
  };
}

module.exports = {
  requiredMinimumAge,
  parseAgeRating,
  evaluateReadiness
};

// Buying without signing in with Roblox.
//
// Roblox lets nobody under 13 authorise an outside app, so those players can
// never sign in here. They type their username instead, and an admin delivers.
//
// A typed name proves nothing, so a guest never becomes the account behind it:
// they get a `users` row of their own (roblox_id empty, the account they named
// in guest_roblox_id) and reach only the orders placed from their own browser.
const crypto = require('node:crypto');
const axios = require('axios');

const TIMEOUT_MS = 8000;
const NAME = /^[A-Za-z0-9_]{3,20}$/;

// The `users` row that owns this visitor's orders: the signed-in account's, or
// the guest's. Only for routes a guest may use; the rest read session.userId.
const buyerId = (req) => req.session?.userId || req.session?.guest?.id || null;
const isGuest = (req) => !req.session?.userId && Boolean(req.session?.guest);
// What the page must send back to show it still means the same person.
const recipientId = (req) => String(req.session?.userId || req.session?.guest?.robloxId || '');

function cleanName(text) {
  const name = String(text ?? '').trim().replace(/^@/, '');
  return NAME.test(name) ? name : null;
}

/** The Roblox account with this username, or null. Throws if Roblox is silent. */
async function findRecipient(name) {
  const { data } = await axios.post('https://users.roblox.com/v1/usernames/users',
    { usernames: [name], excludeBannedUsers: true }, { timeout: TIMEOUT_MS });
  if (!Array.isArray(data?.data)) throw new Error('Unexpected answer from Roblox');
  const [found] = data.data;
  if (!found) return null;
  return { robloxId: String(found.id), username: String(found.name), displayName: String(found.displayName || found.name) };
}

/** Their picture, so a mistyped name is noticed before paying. Never required. */
async function headshot(robloxId) {
  try {
    const { data } = await axios.get('https://thumbnails.roblox.com/v1/users/avatar-headshot', {
      params: { userIds: robloxId, size: '100x100', format: 'Png', isCircular: false }, timeout: 3000
    });
    const url = new URL(data?.data?.[0]?.imageUrl);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.rbxcdn.com')) return null;
    // Inlined: our pages load no images from other sites.
    const image = await axios.get(url.href, { responseType: 'arraybuffer', timeout: 3000, maxContentLength: 200000, maxRedirects: 0 });
    return `data:image/png;base64,${Buffer.from(image.data).toString('base64')}`;
  } catch {
    return null;
  }
}

/** A `users` row for this guest. '#' cannot occur in a real Roblox username. */
function createGuest(dbHelpers, { robloxId, username }) {
  const rowName = `${username}#${crypto.randomBytes(8).toString('hex')}`;
  return new Promise((resolve, reject) => {
    dbHelpers.createGuestUser(rowName, username, robloxId, (error, id) => (error ? reject(error) : resolve({ id, robloxId, username })));
  });
}

module.exports = { buyerId, isGuest, recipientId, cleanName, findRecipient, headshot, createGuest };

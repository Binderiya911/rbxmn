// The manual delivery route: an order that a person finishes by hand.
//
// It is the way out for a buyer who cannot get their game or Game Pass ready,
// or whose pass the bot cannot see: they pay, send the order code to our
// Facebook page, and an admin does the setup with them and closes the order in
// the queue. Priced and created exactly like the others.
//
// The Messenger link is configuration, not code: MESSENGER_URL, e.g.
// https://m.me/yourpage. Read per call for the same reason gamepass-route.js
// reads its flag per call.

// Only links that actually open a Messenger conversation. The URL is handed
// to every buyer's browser, so a typo'd or hostile value must fail closed
// rather than send people somewhere else.
const MESSENGER_HOSTS = ['m.me', 'www.m.me', 'messenger.com', 'www.messenger.com'];

function messengerUrl() {
  const raw = String(process.env.MESSENGER_URL || '').trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !MESSENGER_HOSTS.includes(url.hostname)) return null;
    if (url.pathname === '/' || url.pathname === '') return null;
    // Any query the admin pasted is dropped; the storefront appends its own.
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

// Our Facebook page, where a buyer sends their order code after paying for an
// admin-delivered order. FACEBOOK_PAGE_URL, e.g. https://www.facebook.com/rbxmn
// — on a phone the facebook.com link opens the Facebook app. Falls back to the
// Messenger link, which reaches the same page.
const FACEBOOK_HOSTS = ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'www.fb.com', 'fb.me'];

function facebookPageUrl() {
  const raw = String(process.env.FACEBOOK_PAGE_URL || '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || !FACEBOOK_HOSTS.includes(url.hostname)) return null;
    if (url.pathname === '/' || url.pathname === '') return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

function contactUrl() {
  return facebookPageUrl() || messengerUrl();
}

const MESSENGER_NOT_CONFIGURED_MESSAGE =
  'Үйлчилгээ түр хугацаанд боломжгүй байна. Дэмжлэгтэй холбогдоно уу.';

module.exports = {
  messengerUrl,
  facebookPageUrl,
  contactUrl,
  MESSENGER_NOT_CONFIGURED_MESSAGE
};

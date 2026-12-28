const { gamePassRouteDefault } = require('./gamepass-route');

// The admin's on/off switch for the two methods that depend on the seller bot.
//
// Stored in settings so it can be flipped from the dashboard without a deploy.
// Until an admin has touched a switch, `fallback` applies: Game Pass follows
// GAMEPASS_ROUTE_ENABLED as it always did, and Robux Send is on.
//
// Off means no new orders. An order that already exists can still be paid and
// delivered; closing those too would strand a buyer who has one open.
const METHODS = {
  gamepass: { key: 'method_gamepass_enabled', fallback: gamePassRouteDefault },
  robuxSend: { key: 'method_robux_send_enabled', fallback: () => true }
};

function readSetting(dbHelpers, key) {
  return new Promise((resolve, reject) => {
    dbHelpers.getSetting(key, (error, row) => (error ? reject(error) : resolve(row?.value)));
  });
}

// Fails closed: if the switch cannot be read, an order is refused rather than
// taken for a method an admin may have turned off.
async function isMethodEnabled(dbHelpers, name) {
  const { key, fallback } = METHODS[name];
  try {
    const value = await readSetting(dbHelpers, key);
    if (value === '1') return true;
    if (value === '0') return false;
    return fallback();
  } catch (error) {
    console.error(`Reading ${key} failed:`, error.message);
    return false;
  }
}

async function getMethodSwitches(dbHelpers) {
  const [gamepass, robuxSend] = await Promise.all([
    isMethodEnabled(dbHelpers, 'gamepass'),
    isMethodEnabled(dbHelpers, 'robuxSend')
  ]);
  return { gamepass, robuxSend };
}

function setMethodEnabled(dbHelpers, name, enabled) {
  return new Promise((resolve, reject) => {
    dbHelpers.setSetting(METHODS[name].key, enabled ? '1' : '0', (error) => (error ? reject(error) : resolve()));
  });
}

const isMethodName = (name) => Object.prototype.hasOwnProperty.call(METHODS, name);

const ROBUX_SEND_DISABLED_MESSAGE = 'Robux Send одоогоор идэвхгүй байна. Өөр аргаар захиална уу.';

module.exports = {
  isMethodEnabled,
  isMethodName,
  getMethodSwitches,
  setMethodEnabled,
  ROBUX_SEND_DISABLED_MESSAGE
};

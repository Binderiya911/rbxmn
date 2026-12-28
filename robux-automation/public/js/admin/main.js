// Admin dashboard entry point.
//
// Loaded as `<script type="module">`, so it runs once the document has been
// parsed. Every panel wires its own listeners through an `initX()`; the data
// only loads after /admin/profile confirms there is a live admin session.
//
// The redirect below is a convenience, not a control. Nothing on this page is
// protected by hiding it: every /admin route is behind requireAdminAuth
// server-side, and a visitor who skips the redirect still gets 401s.

import { initNav } from './nav.js';
import { initAccount, loadAdminProfile } from './account.js';
import { initBankAccounts, loadBankAccount } from './banking.js';
import { initOrders, loadOrders, loadAutomationStatus } from './orders.js';
import { initSales, loadSalesStats, loadSalesList } from './stats.js';
import { initStalled, loadStalledOrders } from './stalled.js';
import { initGroup, loadGroupSettings, loadBotStatus, loadMemberships } from './group.js';
import { initCatalog, loadLevels, loadEvents, loadPackages, loadRobuxSendLimits, loadDeliveryMethods } from './catalog.js';
import { initSupport, loadPhoneLinks, loadGiftCards } from './support.js';
import { initReferrals, loadReferralSettings, loadReferralCodes } from './referrals.js';
import { initAudit, loadAuditLog } from './audit.js';
import { initAdmins, loadAdmins } from './admins.js';

initAccount();
initAdmins();
initBankAccounts();
initOrders();
initSales();
initStalled();
initGroup();
initCatalog();
initSupport();
initReferrals();
initAudit();

const once = (load) => {
  let started = null;
  return () => (started ??= load());
};

const salesStats = once(loadSalesStats);

// The orders list feeds the menu's count and the bot check feeds the expired
// token warning, so both load whichever view is open. Everything else waits
// for its view: the server answers these one at a time, and asking for every
// tab at once kept the first one waiting several seconds.
//
// Each loader reports its own failure into its own panel.
const orders = once(loadOrders);
const VIEWS = {
  orders: [orders, salesStats, loadStalledOrders, loadAutomationStatus],
  sales: [() => salesStats().then(loadSalesList)],
  'gift-cards': [loadGiftCards],
  catalog: [loadDeliveryMethods, loadPackages, loadEvents, loadLevels, loadRobuxSendLimits],
  banking: [loadBankAccount],
  referrals: [loadReferralSettings, loadReferralCodes],
  group: [loadGroupSettings, loadMemberships],
  users: [loadPhoneLinks],
  audit: [loadAuditLog]
};

const opened = new Set();
function openView(id) {
  if (opened.has(id)) return;
  opened.add(id);
  VIEWS[id]?.forEach((load) => load());
}

async function boot() {
  // Asked together with the first view, not before it: the server only sends
  // this page to a signed-in admin, so waiting for the answer gains nothing.
  const session = loadAdminProfile();
  initNav(openView);
  orders();
  loadBotStatus();

  try {
    if ((await session).role === 'owner') loadAdmins();
  } catch {
    window.location.replace('/admin-login');
  }
}

boot();

// The Roblox group Robux are paid out from: which group it is, the bot
// account that operates it, and each buyer's membership clock.

import { $, escapeHtml, showResult, setLoading } from '../common/dom.js';
import { request, jsonBody } from '../common/api.js';
import { formatNumber, formatStoredDateTime } from '../common/format.js';
import { confirmDialog } from './dialog.js';

export async function loadGroupSettings() {
  try {
    const data = await request('/admin/group', undefined, 'Группын мэдээлэл авч чадсангүй.');
    $('group-id-input').value = data.groupId;
    $('group-name-status').textContent = data.groupId
      ? `Одоогийн групп: ${data.groupName || `#${data.groupId}`}`
      : 'Тохируулагдаагүй байна.';
  } catch (error) {
    $('group-name-status').textContent = error.message;
  }
}

function groupRobuxText(data) {
  if (!data.connected) return 'Bot холбогдоогүй тул харах боломжгүй.';
  if (data.sessionValid === false) return 'Bot-ийн token хүчингүй тул харах боломжгүй.';
  if (data.groupRobuxError === 'denied') return 'Bot-ийн role-д группын үлдэгдэл харах эрх алга.';
  if (data.groupRobuxError) return 'Roblox-оос авч чадсангүй. Хуудсаа шинэчилнэ үү.';
  return Number.isFinite(data.groupRobux) ? `${formatNumber(data.groupRobux)} Robux` : 'Групп тохируулаагүй байна.';
}

// The dashboard is often left open all day, and the token can die at any time.
// Rechecked when someone uses the page, never on a timer: every request renews
// the admin login, so a timer would keep a forgotten tab signed in for good.
const BOT_CHECK_MS = 5 * 60 * 1000;
function watchBotStatus() {
  let checkedAt = Date.now();
  const recheck = () => {
    if (document.hidden || Date.now() - checkedAt < BOT_CHECK_MS) return;
    checkedAt = Date.now();
    loadBotStatus();
  };
  window.addEventListener('focus', recheck);
  document.addEventListener('visibilitychange', recheck);
  document.addEventListener('pointerdown', recheck);
}

export async function loadBotStatus() {
  try {
    const data = await request('/admin/bot', undefined, 'Bot-ийн мэдээлэл авч чадсангүй.');
    // sessionValid is a live check against Roblox: a saved cookie can stop
    // working at any time, and this is where an admin should find out —
    // not from a failed delivery.
    $('bot-expired-alert').hidden = !(data.connected && data.sessionValid === false);
    $('group-robux').textContent = groupRobuxText(data);
    $('bot-status').textContent = !data.connected
      ? 'Холбогдоогүй байна.'
      : data.sessionValid === false
        ? `⚠ ${data.username}: Roblox нэвтрэлт (cookie) хүчингүй болсон. Доор шинэ cookie оруулна уу.`
        : `Холбогдсон: ${data.username} (ID ${data.robloxId})`;
    // The server reports whether a secret exists, never what it is.
    $('bot-2fa-status').textContent = data.twoFactorReady
      ? 'Тохируулсан. Roblox 2FA асуувал систем өөрөө хариулна.'
      : 'Тохируулаагүй байна. Bot дээр 2FA асаалттай бол payout зогсоно.';
  } catch (error) {
    $('bot-status').textContent = error.message;
  }
}

export async function loadMemberships() {
  try {
    const data = await request('/admin/group/memberships', undefined, 'Гишүүнчлэлийн мэдээлэл авч чадсангүй.');
    if (!data.memberships.length) {
      $('memberships-list').innerHTML = '<p class="hint">Бүртгэгдсэн гишүүнчлэл алга.</p>';
      return;
    }
    $('memberships-list').innerHTML = data.memberships.map((member) => `
      <div class="editable-row">
        <div>
          <strong>${escapeHtml(member.username)}</strong>
          <small>${Number(member.daysInGroup)} / ${Number(data.requiredDays)} хоног · ${member.source === 'accepted' ? 'Бид элсүүлсэн' : 'Тэмдэглэсэн'} · ${formatStoredDateTime(member.joinedAt)}</small>
        </div>
        <div class="action-buttons">
          <span class="badge ${member.eligible ? 'badge-active' : 'badge-pending'}">${member.eligible
            ? 'Боломжтой'
            : `${Number(data.requiredDays) - Number(member.daysInGroup)} хоног үлдсэн`}</span>
          <button class="btn btn-sm btn-danger" type="button" data-reset-membership="${Number(member.userId)}">Хугацаа шинэчлэх</button>
        </div>
      </div>`).join('');
  } catch (error) {
    showResult($('memberships-result'), error.message, true);
  }
}

function initGroupForm() {
  $('save-group-btn').addEventListener('click', async () => {
    const button = $('save-group-btn');
    setLoading(button, true, 'Хадгалж байна…');
    try {
      const data = await request(
        '/admin/group',
        jsonBody('PUT', { groupId: $('group-id-input').value.trim() }),
        'Группын ID шалгаж чадсангүй.'
      );
      $('group-name-status').textContent = `Одоогийн групп: ${data.groupName}`;
      showResult($('group-result'), 'Группын мэдээлэл хадгалагдлаа.');
      await loadBotStatus();
    } catch (error) {
      showResult($('group-result'), error.message, true);
    } finally {
      setLoading(button, false);
    }
  });
}

function initBotAccount() {
  $('connect-bot-btn').addEventListener('click', async () => {
    const cookie = $('bot-cookie-input').value.trim();
    if (!cookie) {
      showResult($('bot-result'), 'Cookie утгаа оруулна уу.', true);
      return;
    }
    const button = $('connect-bot-btn');
    setLoading(button, true, 'Холбож байна…');
    try {
      const data = await request('/admin/bot', jsonBody('PUT', { cookie }), 'Bot холбож чадсангүй.');
      // Cleared immediately: this is a full Roblox session cookie, and there
      // is no reason for it to sit in a DOM node after it has been sent.
      $('bot-cookie-input').value = '';
      $('bot-status').textContent = `Холбогдсон: ${data.username} (ID ${data.robloxId})`;
      showResult($('bot-result'), 'Bot аккаунт амжилттай холбогдлоо.');
      await loadBotStatus();
    } catch (error) {
      showResult($('bot-result'), error.message, true);
    } finally {
      setLoading(button, false);
    }
  });

  $('save-bot-2fa-btn').addEventListener('click', async () => {
    const totpSecret = $('bot-totp-input').value.trim();
    if (!totpSecret) {
      showResult($('bot-2fa-result'), 'Authenticator секретээ оруулна уу.', true);
      return;
    }
    const button = $('save-bot-2fa-btn');
    setLoading(button, true, 'Хадгалж байна…');
    try {
      await request('/admin/bot/two-factor', jsonBody('PUT', { totpSecret }), '2FA секрет хадгалж чадсангүй.');
      // Same reasoning as the cookie above: this is the seed to the bot's
      // second factor, and it has no business sitting in a DOM node.
      $('bot-totp-input').value = '';
      showResult($('bot-2fa-result'), '2FA секрет хадгалагдлаа.');
      await loadBotStatus();
    } catch (error) {
      showResult($('bot-2fa-result'), error.message, true);
    } finally {
      setLoading(button, false);
    }
  });

  $('clear-bot-2fa-btn').addEventListener('click', async () => {
    const confirmed = await confirmDialog(
      '2FA секрет устгах',
      'Bot дээр 2FA асаалттай хэвээр бол дараагийн payout амжилтгүй болж, захиалга дараалалд буцна.',
      { confirmLabel: 'Устгах', danger: true }
    );
    if (!confirmed) return;

    const button = $('clear-bot-2fa-btn');
    button.disabled = true;
    try {
      await request('/admin/bot/two-factor', jsonBody('PUT', { totpSecret: '' }), '2FA секрет устгаж чадсангүй.');
      showResult($('bot-2fa-result'), '2FA секрет устгагдлаа.');
      await loadBotStatus();
    } catch (error) {
      showResult($('bot-2fa-result'), error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  $('disconnect-bot-btn').addEventListener('click', async () => {
    const button = $('disconnect-bot-btn');
    button.disabled = true;
    try {
      await request('/admin/bot', { method: 'DELETE' }, 'Bot салгаж чадсангүй.');
      showResult($('bot-result'), 'Bot аккаунтын холболт салгагдлаа.');
      await loadBotStatus();
    } catch (error) {
      showResult($('bot-result'), error.message, true);
    } finally {
      button.disabled = false;
    }
  });
}

function initMemberships() {
  $('memberships-list').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-reset-membership]');
    if (!button) return;

    const confirmed = await confirmDialog(
      'Гишүүнчлэлийн хугацааг шинэчлэх',
      'Хүлээх хугацаа өнөөдрөөс дахин эхэлнэ.',
      { confirmLabel: 'Шинэчлэх', danger: true }
    );
    if (!confirmed) return;

    button.disabled = true;
    try {
      await request(
        `/admin/group/memberships/${button.dataset.resetMembership}`,
        { method: 'DELETE' },
        'Шинэчилж чадсангүй.'
      );
      showResult($('memberships-result'), 'Гишүүнчлэлийн хугацаа шинэчлэгдлээ.');
      await loadMemberships();
    } catch (error) {
      showResult($('memberships-result'), error.message, true);
      button.disabled = false;
    }
  });
}

const FRIEND_TEXT = {
  Friends: 'Найз болсон',
  RequestReceived: 'Найзын хүсэлт ирсэн, хүлээгдэж байна',
  RequestSent: 'Bot хүсэлт илгээсэн, хүлээгдэж байна',
  NotFriends: 'Найз биш'
};

function initBotPassTest() {
  let last = null;
  const idle = () => {
    last = null;
    $('bot-pass-facts').hidden = true;
    $('bot-pass-friend').hidden = true;
    $('bot-pass-buy').hidden = true;
  };

  async function check() {
    const passId = $('bot-pass-id').value.trim();
    const universeId = $('bot-pass-universe').value.trim();
    idle();
    if (!/^\d+$/.test(passId)) {
      showResult($('bot-pass-result'), 'Game Pass ID-гаа тоогоор оруулна уу.', true);
      return;
    }
    const data = await request(
      `/admin/bot/pass/${passId}?${new URLSearchParams({ universeId })}`, undefined, 'Шалгаж чадсангүй.'
    );
    const yes = (value, on, off) => (value === null ? 'Roblox хариу өгсөнгүй' : value ? on : off);
    const facts = [
      `Зарагдаж байгаа эсэх: ${data.isForSale ? `Тийм, ${formatNumber(data.price)} Robux` : 'Үгүй'}`,
      `Bot авсан эсэх: ${yes(data.owned, 'Аль хэдийн авсан', 'Аваагүй')}`,
      `Эзэнтэй нь: ${FRIEND_TEXT[data.friend] || 'Roblox хариу өгсөнгүй'}`
    ];
    if (universeId) {
      facts.push(`Тоглоом руу орж чадах эсэх: ${data.game ? (data.game.playable ? 'Тийм' : `Үгүй (${data.game.status})`) : 'Roblox хариу өгсөнгүй'}`);
    }
    $('bot-pass-facts').innerHTML = facts.map((fact) => `<li>${escapeHtml(fact)}</li>`).join('');
    $('bot-pass-facts').hidden = false;
    $('bot-pass-friend').hidden = data.friend !== 'RequestReceived';
    $('bot-pass-buy').hidden = !data.isForSale || data.owned === true || data.price > data.maxPrice;
    $('bot-pass-buy').textContent = `Bot-оор ${formatNumber(data.price)} Robux-аар авах`;
    last = { passId, price: data.price, sellerId: data.sellerId, botUsername: data.botUsername };
  }

  // Every action ends by asking Roblox again, so the list shows the outcome.
  const run = (id, label, action) => $(id).addEventListener('click', async () => {
    const button = $(id);
    $('bot-pass-result').hidden = true;
    setLoading(button, true, label);
    let outcome = null;
    try {
      outcome = await action();
    } catch (error) {
      showResult($('bot-pass-result'), error.message, true);
    } finally {
      setLoading(button, false);
    }
    if (!outcome) return;
    await check().catch(() => {});
    showResult($('bot-pass-result'), outcome);
  });

  run('bot-pass-check', 'Шалгаж байна…', check);
  run('bot-pass-friend', 'Зөвшөөрч байна…', async () => (
    await request('/admin/bot/friend', jsonBody('POST', { robloxId: last.sellerId }), 'Зөвшөөрч чадсангүй.')
  ).message);
  run('bot-pass-buy', 'Авч байна…', async () => {
    const { passId, price, botUsername } = last;
    const confirmed = await confirmDialog(
      'Bot-оор Game Pass авах',
      `${botUsername} аккаунтаас ${formatNumber(price)} Robux зарцуулна. Буцаах боломжгүй.`,
      { confirmLabel: `${formatNumber(price)} Robux зарцуулах` }
    );
    if (!confirmed) return null;
    return (await request(
      `/admin/bot/pass/${passId}/buy`, jsonBody('POST', { expectedPrice: price }), 'Худалдан авч чадсангүй.'
    )).message;
  });
  ['bot-pass-id', 'bot-pass-universe'].forEach((id) => $(id).addEventListener('input', idle));
}

export function initGroup() {
  initGroupForm();
  initBotAccount();
  initBotPassTest();
  initMemberships();
  watchBotStatus();
}

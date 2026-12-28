// One wording of where a buyer's VIP stands, shared by the checkout and the
// account page. `vip` is what GET /group/membership returns, which is also the
// `group` entry of /order/eligibility.

function day(iso) {
  // Ulaanbaatar time, whatever the device is set to.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(iso));
  return parts.replaceAll('-', '.');
}

const daysUntil = (iso) => Math.max(1, Math.ceil((new Date(iso) - Date.now()) / 86400000));

/** @returns {{ tone: 'open'|'wait'|'blocked', badge: string, title: string, text: string }} */
export function vipView(vip) {
  const days = Number(vip.requiredDays ?? 14);
  const wait = { tone: 'wait', badge: `VIP ${days} хоног` };

  if (vip.status === 'ineligible') return {
    tone: 'blocked',
    badge: 'VIP ✕',
    title: 'VIP цэнэглэлт боломжгүй.',
    text: 'Roblox таны аккаунтад группээс Robux авахыг зөвшөөрөхгүй байна (Ineligible for the group payout). Өөр аргаар цэнэглэнэ үү.'
  };
  if (vip.status === 'unknown') return {
    ...wait,
    title: 'VIP төлөв тодорхойгүй байна.',
    text: 'Roblox дээр шалгаж чадсангүй. Түр хүлээгээд дахин шалгана уу.'
  };
  if (vip.status === 'not_member') return {
    ...wait,
    title: 'Та манай группт нэгдээгүй байна.',
    text: `Группт нэгдсэнээс хойш ${days} хоног, анхны цэнэглэлтээс хойш ${days} хоног болоход VIP нээгдэнэ.`
  };
  if (vip.eligible) return {
    tone: 'open',
    badge: 'VIP ✓',
    title: 'VIP эрх нээлттэй.',
    text: 'Админд бичихгүйгээр шууд цэнэглэнэ.'
  };

  if (vip.unlocksAt) return {
    ...wait,
    title: `VIP ${day(vip.unlocksAt)}-нд нээгдэнэ.`,
    text: `${daysUntil(vip.unlocksAt)} хоног үлдлээ.`
      + (vip.estimated ? ' Группт нэгдсэн огноо тодорхойгүй тул үүнээс эрт нээгдэж магадгүй.' : '')
  };

  // No order delivered yet, so there is no date to give: that clock has not
  // started. Say how the group half stands.
  return {
    ...wait,
    title: vip.status === 'ready' ? 'Группийн шаардлага хангасан.' : `Группийн хугацаа ${day(vip.membershipUnlocksAt)}-нд дуусна.`,
    text: `VIP нь анхны цэнэглэлт тань хүргэгдсэнээс хойш ${days} хоногийн дараа нээгдэнэ.`
  };
}

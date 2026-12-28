import { formatMnt, formatNumber } from '../common/format.js';
import { signInHere } from './oauth.js';

// No "do not show again" flag. Every order, including a retry from history,
// has its own recipient and payment review. Closing or Escape cancels it.
export async function confirmTopup({ username, method, robux, amountMnt, productName, switchAccount }) {
  if (!username) throw new Error('Аккаунтаа дахин шалгахын тулд хуудсаа шинэчилнэ үү.');
  const fruit = method === 'fruit';
  if (fruit && !productName) throw new Error('Бүтээгдэхүүнээ дахин шалгана уу.');
  const pending = method === 'gamepass';
  const vip = method === 'group';
  const dialog = document.createElement('dialog');
  dialog.className = 'rbx-review' + (fruit ? ' is-fruit' : vip ? ' is-vip' : '');
  dialog.setAttribute('aria-labelledby', 'review-title');
  dialog.setAttribute('aria-describedby', 'review-desc');
  dialog.innerHTML = `
    <form method="dialog">
      <div class="review-banner">
        <div><small>${fruit ? 'BLOX FRUITS' : vip ? 'VIP · ШУУД' : 'АНХААР · PENDING ROBUX'}</small>
        <h2 id="review-title">${fruit ? 'Permanent' : vip ? 'Шууд цэнэглэлт' : '5 хоног'}</h2>
        <b>${fruit ? 'Оператор хүргэнэ' : vip ? 'Автомат хүргэлт' : pending ? 'орчим хүлээнэ' : 'зөвхөн Game Pass үед'}</b></div>
        <img src="/img/avatars/${fruit ? 'wizard' : vip ? 'success-thumbs' : 'alert-red'}.webp" alt="">
      </div>
      <div class="review-content">
        <p id="review-desc"></p>
        <div class="review-recipient">
          <small>Хүлээн авах Roblox аккаунт</small>
          <strong dir="ltr"></strong>
          <button type="button" value="switch">Өөр аккаунтаар нэвтрэх</button>
        </div>
        <div class="review-total"><b></b><strong></strong></div>
        <label><input type="checkbox" required> <span></span></label>
        <button class="review-ok" value="pay" disabled>Төлбөр рүү үргэлжлүүлэх</button>
        <button value="cancel" formnovalidate>Буцах</button>
      </div>
    </form>`;
  const find = (selector) => dialog.querySelector(selector);
  find('#review-desc').textContent = fruit
    ? 'Энэ нь тоглоом доторх байнгын жимсний захиалга. Robux нэмэгдэхгүй. Төлсний дараа захиалгын ID-гаа манай Facebook хуудсанд илгээнэ үү.'
    : pending
    ? 'Хүргэлт эхлэхээс өмнө буцаалт хүсэж болно. Game Pass зарагдаж Robux Pending хэсэгт орсны дараа төлбөр буцаахгүй. Дахин төлөх шаардлагагүй.'
    : vip ? 'Төлбөр баталгаажмагц группээр автоматаар цэнэглэнэ. Амжилттай хүрсэн бол төлбөр буцаахгүй.'
    : method === 'robux_send' ? 'Захиалгын кодоо админд илгээнэ үү. Аккаунтын асуудлаас болж Robux Send хүргэх боломжгүйг баталгаажуулснаас хойш 24 цагийн дотор төлбөрийг буцаана.'
    : '5 хоногийн хүлээлт зөвхөн Game Pass-д хамаарна. Та админаар цэнэглүүлэхээр сонгосон. Төлбөр баталгаажсаны дараа захиалгын кодоо админд илгээнэ.';
  find('.review-recipient strong').textContent = '@' + username;
  find('.review-total b').textContent = fruit ? productName : formatNumber(robux) + ' Robux';
  find('.review-total strong').textContent = formatMnt(amountMnt);
  find('label span').textContent = pending ? 'Аккаунт зөв. 5 орчим хоног хүлээхийг ойлголоо.' : 'Хүлээн авах аккаунт болон дүн зөв.';
  const input = find('input');
  find('button[value=switch]').onclick = () => dialog.close('switch');
  input.onchange = () => { find('.review-ok').disabled = !input.checked; };
  document.body.append(dialog);
  const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
  try {
    dialog.showModal();
    input.focus({preventScroll:true});
    await closed;
    if (dialog.returnValue === 'switch') await (switchAccount ? switchAccount() : signInHere('/#checkout'));
    return dialog.returnValue === 'pay' && input.checked;
  } finally { dialog.remove(); }
}

export function rememberCheckout(id) {
  try { sessionStorage.setItem('rbxmn:checkout-return', String(id)); } catch {}
}
export function takeCheckout() {
  try {
    const id = sessionStorage.getItem('rbxmn:checkout-return');
    sessionStorage.removeItem('rbxmn:checkout-return');
    return id;
  } catch { return null; }
}

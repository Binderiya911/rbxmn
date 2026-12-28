import { tiers, quoteRobux, fruits } from '../common/shop.mjs';
import { $ } from '../common/dom.js';
import { request } from '../common/api.js';
import { formatMnt, formatNumber } from '../common/format.js';
import { initShell } from './shell.js';

initShell();

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function priceRow(a,b,c) {
  const tr = document.createElement('tr');
  tr.append(cell(a),cell(b),cell(c));
  return tr;
}

$('price-rows').replaceChildren(...tiers.map(({min,discount}, i)=>{
  const max = tiers[i+1]?.min;
  return priceRow(formatNumber(min)+(max ? '–'+formatNumber(max-1) : '+'), discount+'%', quoteRobux(min).unitPrice+' ₮');
}));
$('fruit-rows').replaceChildren(...fruits.map(f=>priceRow(f.name,formatNumber(f.amount)+' Robux',formatMnt(quoteRobux(f.amount).total))));

// Gift cards still use the separately configured rate.
(async function loadRate() {
  try {
    const data = await request('/pricing');
    const rate = Number(data.pricePer100) || 0;
    if (!rate) return;
    $('gift-rate').textContent = formatMnt(rate);
  } catch {
    /* the gift card line keeps its dash */
  }
})();

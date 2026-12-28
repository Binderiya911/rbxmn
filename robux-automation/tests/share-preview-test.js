// What Facebook, Messenger and the others show when someone shares a page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '../public');
const SITE = 'https://rbx.mn';
const png = fs.readFileSync(path.join(PUBLIC, 'og-banner.png'));
const size = { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
assert.deepEqual(size, { width: 1200, height: 630 });
assert.ok(png.length < 300 * 1024, 'WhatsApp skips large previews');

const titles = new Set();
const pages = fs.readdirSync(PUBLIC).filter((name) => name.endsWith('.html') && !name.startsWith('admin'));
for (const page of pages) {
  const html = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
  const tags = (attribute, name) => [...html.matchAll(new RegExp(`<meta ${attribute}="${name}" content="([^"]*)">`, 'g'))].map((m) => m[1]);
  const og = (name) => {
    const found = tags('property', `og:${name}`);
    assert.equal(found.length, 1, `${page}: og:${name}`);
    return found[0];
  };
  const url = SITE + (page === 'index.html' ? '/' : `/${page.slice(0, -5)}`);
  assert.equal(og('url'), url, page);
  assert.equal(og('site_name'), 'RBX.MN');
  assert.equal(og('type'), 'website');
  assert.equal(og('locale'), 'mn_MN');
  // Relative addresses are ignored by Facebook.
  assert.equal(og('image'), `${SITE}/og-banner.png`);
  assert.equal(og('image:width'), String(size.width));
  assert.equal(og('image:height'), String(size.height));
  assert.ok(og('image:alt'));
  assert.deepEqual(tags('name', 'twitter:card'), ['summary_large_image'], page);
  const title = og('title');
  assert.match(title, /RBX\.MN/);
  assert.ok(title.length <= 60, `${page}: title is cut off`);
  assert.ok(!titles.has(title), `${page}: same title as another page`);
  titles.add(title);
  const description = og('description');
  assert.ok(description.length >= 30 && description.length <= 160, `${page}: description is ${description.length} long`);
  const canonical = html.match(/<link rel="canonical" href="([^"]*)">/)?.[1];
  if (/name="robots" content="noindex/.test(html)) assert.equal(canonical, undefined, page);
  else assert.equal(canonical, url, page);
}
assert.equal(pages.length, 11);
console.log('Share preview tests passed.');

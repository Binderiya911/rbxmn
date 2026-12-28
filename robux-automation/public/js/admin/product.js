import { fruits, fruitFrame } from '../common/shop.mjs';

// Match stored product titles against the same artwork as the storefront.
export function productIcon(title) {
  if (!title) return '<span class="robux-art" aria-hidden="true"></span>';
  const fruit = fruits.find(item => item.title === title);
  if (!fruit) return '';
  const sheet = fruit.index < 20 ? 'a' : 'b';
  return `<svg class="fruit-art" aria-hidden="true" viewBox="${fruitFrame(fruit.index)}">
    <image href="/img/fruits/collection-${sheet}.jpg" width="1024" height="1536"/>
  </svg>`;
}

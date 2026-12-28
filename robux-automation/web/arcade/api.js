import { request, jsonBody } from '../../public/js/common/api.js';
export { request };
export const post = (path, body = {}) => request('/rewards/' + path, jsonBody('POST', body));
export const statuses = {
  pending: 'Хүлээгдэж байна',
  processing: 'Шалгаж байна',
  delivered: 'Хүргэсэн',
  refunded: 'Оноог буцаасан',
  approved: 'Идэвхтэй',
  blocked: 'Эрх хаалттай',
  awaiting_payment: 'Төлбөр хүлээж байна',
  redeemed: 'Ашигласан'
};

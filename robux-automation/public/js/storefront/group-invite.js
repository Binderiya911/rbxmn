// "Join our group" — asked only when the buyer presses «Төлөх».
// While the group page is open we keep asking whether they have joined, and
// carry on by ourselves once they have.
//
// The server checks membership before it opens the payment page
// (/orders/:id/checkout). A buyer who is not in our Roblox group gets a
// `group_join_required` refusal, and this dialog: join on Roblox, come back,
// continue. The server accepts the pending join request on the retry, so the
// second press goes straight through to payment.

import { $, showResult, setLoading } from '../common/dom.js';
import { openGroupWindow, watchForJoin } from '../common/join-watch.js';
import { loadFulfillmentRoute } from './fulfilment.js';

let retryPay = null;

export function isGroupJoinRequired(error) {
  return error?.data?.reason === 'group_join_required';
}

/**
 * Opens the dialog. `retry` re-runs the payment; it should throw the same
 * refusal again if the buyer still is not a member.
 */
export function openGroupJoinDialog(groupUrl, retry) {
  const dialog = $('group-join-dialog');
  if (!dialog) return;
  retryPay = retry;
  if (groupUrl) $('join-dialog-link').href = groupUrl;
  $('group-join-result').hidden = true;
  if (!dialog.open) dialog.showModal();
}

export function initGroupInvite() {
  const dialog = $('group-join-dialog');
  if (!dialog) return;

  // Back from the group page: check again without another press.
  let awaitingJoin = false;
  let stopWatch = () => {};
  const carryOn = () => { if (dialog.open) $('group-join-continue').click(); };
  const returned = () => {
    if (!awaitingJoin || document.hidden) return;
    awaitingJoin = false;
    carryOn();
  };
  const openAndWatch = (event, onJoined) => {
    const url = event.currentTarget.href;
    event.preventDefault();
    openGroupWindow(url);
    stopWatch();
    stopWatch = watchForJoin(onJoined);
  };
  $('join-dialog-link').addEventListener('click', (event) => {
    awaitingJoin = true;
    openAndWatch(event, carryOn);
    showResult($('group-join-result'), 'Таныг группд нэгдэхийг хүлээж байна…');
  });
  // The same link beside the VIP card: nothing to pay yet, only a refresh.
  $('group-join-link').addEventListener('click', (event) => openAndWatch(event, loadFulfillmentRoute));
  dialog.addEventListener('close', () => stopWatch());
  window.addEventListener('focus', returned);
  document.addEventListener('visibilitychange', returned);

  $('group-join-close').addEventListener('click', () => dialog.close());

  $('group-join-continue').addEventListener('click', async () => {
    if (!retryPay) return;
    const button = $('group-join-continue');
    setLoading(button, true, 'Шалгаж байна…');
    try {
      await retryPay();
      dialog.close();
    } catch (error) {
      showResult(
        $('group-join-result'),
        isGroupJoinRequired(error)
          ? 'Таныг группд хараахан харагдахгүй байна. Roblox дээр Join дарсан эсэхээ шалгаад хэдэн секундийн дараа дахин оролдоно уу.'
          : error.message,
        true
      );
    } finally {
      setLoading(button, false);
    }
  });
}

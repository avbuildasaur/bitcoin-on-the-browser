const id = new URLSearchParams(location.search).get("id");
const detail = document.getElementById("detail");
const status = document.getElementById("status");
const send = document.getElementById("send");
const title = document.getElementById("title");

chrome.runtime.sendMessage({ type: "pay-preview", id }, (res) => {
  if (!res || !res.ok) {
    detail.textContent = "This request expired. Close this window and try again from the match.";
    send.disabled = true;
    return;
  }
  if (res.mode === "sign") {
    title.textContent = "Approve the payout";
    send.textContent = "Approve";
    detail.textContent = "This does not send new coins. It lets the locked stake pay the winner when the match ends, with no second approval.";
    return;
  }
  detail.textContent = "Lock " + res.amountSats + " sats at " + res.to + ". They stay there until the match pays the winner. A network fee is extra.";
});

send.addEventListener("click", () => {
  send.disabled = true;
  status.textContent = "Working…";
  chrome.runtime.sendMessage({ type: "pay-confirm", id }, (res) => {
    if (res && res.ok) {
      status.textContent = res.txid ? "Locked. " + res.txid : "Approved. The match can pay the winner on its own.";
    } else {
      status.textContent = (res && res.error) || "The wallet did not finish.";
      send.disabled = false;
    }
  });
});

document.getElementById("cancel").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "pay-cancel", id }, () => window.close());
});

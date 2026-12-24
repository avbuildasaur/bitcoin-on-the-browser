// Page bridge. The site can ask for the address and request a stake send.
// Sends never happen here. The background opens its own confirm window.

window.addEventListener("message", function (event) {
  if (event.source !== window || event.origin !== location.origin) return;
  var data = event.data;
  if (!data || data.source !== "botb-page" || !data.id) return;
  if (data.kind !== "status" && data.kind !== "pay" && data.kind !== "sign") return;
  var msg = data.kind === "status"
    ? { type: "page-status" }
    : data.kind === "sign"
      ? { type: "page-sign", id: data.id, spends: data.spends }
      : { type: "page-pay", id: data.id, to: data.to, amountSats: data.amountSats };
  chrome.runtime.sendMessage(msg, function (result) {
    window.postMessage({ source: "botb-ext", id: data.id, result: result || { ok: false, error: "Wallet did not answer." } }, location.origin);
  });
});

chrome.runtime.onMessage.addListener(function (msg) {
  if (!msg || msg.source !== "botb-ext" || !msg.id) return;
  window.postMessage({ source: "botb-ext", id: msg.id, result: msg.result }, location.origin);
});

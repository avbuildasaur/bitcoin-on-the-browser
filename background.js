importScripts("bitcoinjs.min.js", "seed.js", "vault.js");

function sessionGet(key) {
  return chrome.storage.session.get(key).then(function (stored) {
    return stored[key] || null;
  });
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!sender || sender.id !== chrome.runtime.id) return;
  if (!msg || !msg.type) return;

  if (msg.type === "page-status" && sender.tab) {
    BotbVault.handle({ type: "status" }).then(function (res) {
      sendResponse({
        ok: !!res.ok,
        unlocked: !!res.unlocked,
        hasVault: !!res.hasVault,
        address: res.address || null,
        pubkeyHex: res.pubkeyHex || null,
      });
    });
    return true;
  }

  if (msg.type === "page-pay" && sender.tab) {
    var amount = Number(msg.amountSats);
    var to = typeof msg.to === "string" ? msg.to.trim() : "";
    if (!/^tb1[ac-hj-np-z02-9]{14,90}$/.test(to) || !Number.isInteger(amount) || amount < 1 || amount > 1000000) {
      sendResponse({ ok: false, error: "That stake cannot be sent." });
      return;
    }
    var pending = { id: msg.id, mode: "fund", to: to, amountSats: amount, tabId: sender.tab.id };
    chrome.storage.session.set({ bendPay: pending }).then(function () {
      chrome.windows.create({
        url: chrome.runtime.getURL("confirm.html?id=" + encodeURIComponent(msg.id)),
        type: "popup",
        width: 380,
        height: 420,
      });
      sendResponse({ ok: true, pending: true });
    });
    return true;
  }

  if (msg.type === "page-sign" && sender.tab) {
    var spends = Array.isArray(msg.spends) ? msg.spends.slice(0, 2) : [];
    if (spends.length < 1) {
      sendResponse({ ok: false, error: "That stake cannot be signed." });
      return;
    }
    chrome.storage.session.set({ bendPay: { id: msg.id, mode: "sign", spends: spends, tabId: sender.tab.id } }).then(function () {
      chrome.windows.create({
        url: chrome.runtime.getURL("confirm.html?id=" + encodeURIComponent(msg.id)),
        type: "popup",
        width: 380,
        height: 460,
      });
      sendResponse({ ok: true, pending: true });
    });
    return true;
  }

  if ((msg.type === "pay-preview" || msg.type === "pay-confirm" || msg.type === "pay-cancel") && sender.tab) {
    sendResponse({ ok: false, error: "Confirm this inside the wallet window." });
    return;
  }

  if (msg.type === "pay-preview") {
    sessionGet("bendPay").then(function (pending) {
      if (!pending || pending.id !== msg.id) {
        sendResponse({ ok: false, error: "Nothing to send." });
        return;
      }
      if (pending.mode === "sign") {
        sendResponse({ ok: true, mode: "sign" });
        return;
      }
      sendResponse({ ok: true, mode: "fund", to: pending.to, amountSats: pending.amountSats });
    });
    return true;
  }

  if (msg.type === "pay-cancel") {
    sessionGet("bendPay").then(function (pending) {
      if (pending && pending.id === msg.id && pending.tabId) {
        chrome.tabs.sendMessage(pending.tabId, {
          source: "botb-ext",
          id: pending.id,
          result: { ok: false, error: "Cancelled." },
        });
      }
      return chrome.storage.session.remove("bendPay");
    }).then(function () {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "pay-confirm") {
    sessionGet("bendPay").then(function (pending) {
      if (!pending || pending.id !== msg.id) throw new Error("Nothing to send.");
      var job = pending.mode === "sign"
        ? BotbVault.handle({ type: "sign-stakes", spends: pending.spends })
        : BotbVault.handle({ type: "send", to: pending.to, amountSats: pending.amountSats });
      return job.then(function (res) {
        if (pending.tabId) {
          chrome.tabs.sendMessage(pending.tabId, { source: "botb-ext", id: pending.id, result: res });
        }
        return chrome.storage.session.remove("bendPay").then(function () {
          return res;
        });
      });
    }).then(sendResponse, function (err) {
      sendResponse({ ok: false, error: (err && err.message) || "The send did not go out." });
    });
    return true;
  }

  BotbVault.handle(msg).then(sendResponse);
  return true;
});

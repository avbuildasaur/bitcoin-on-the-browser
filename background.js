importScripts("bitcoinjs.min.js", "seed.js", "vault.js");

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!sender || sender.id !== chrome.runtime.id) return;
  BotbVault.handle(msg).then(sendResponse);
  return true;
});

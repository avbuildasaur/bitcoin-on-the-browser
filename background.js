// Background service worker
// Self-custodial key management would live here.
// Never expose private keys to popup.

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bitcoin on the Browser installed');
});

// TODO: Implement HD wallet derivation, encrypted vault in chrome.storage,
// BOLT12 offer generation via LDK or compatible Lightning node connection.
// Privacy: Use blinded paths so QR reveals neither node pubkey nor IP.
# Bitcoin on the Browser

Bend it like Bitcoin is a match for two people. Kick a bitcoin with a friend. Winner takes all. First to 5.

The live page is [https://bitcoin-on-the-browser.grok.me/](https://bitcoin-on-the-browser.grok.me/). The wallet lives on that page. It is built on the [Wavelength SDK](https://wavelength.lightning.engineering/introduction/what-is-wavelength-sdk/) by Lightning Labs. Signet only. These are not real coins. You do not install an extension to play.

## How a match works

- Create or unlock a wallet in the page. The seed stays in the browser. A password only unlocks it on this device.
- If the wallet is short, the page shows a code for 10,000 signet sats. Scan it with a signet wallet. You stay on the page. A normal Bitcoin app will refuse the code.
- Lock the stake from that wallet, or lock with an empty wallet and scan a second code to pay the stake from a signet wallet on your phone.
- Or both players choose Play with no coins. The match starts, and nothing moves.
- When someone reaches 5, the winner is paid from the locks. A fee comes out of the lock.
- If a real lock never starts, it can be refunded after one hour.
- Open the live page in its own tab. The wallet needs the page to load on its own. A preview frame keeps it from starting.

## This repository

This repo is the older Chrome extension, v0.5.3, testnet. The live page no longer uses it. The extension can still hold a testnet wallet on its own.

- 12-word BIP39 backup, shown once. The on-chain address is BIP84 testnet `m/84'/1'/0'/0/0`.
- The words are encrypted on this device (AES-GCM). The password is not a backup.
- Signing stays in the extension background. The popup never holds the seed.
- Receive, send, and a fixed 1000 sat fee.
- A Lightning seed is derived at `m/535'/0'/0'` and kept in memory only while the wallet is unlocked. Nothing on the network uses it yet.

## Try the extension locally

1. Clone the repo.
2. Download the library (see GET_LIB.md):

   ```bash
   curl -sL "https://cdn.jsdelivr.net/npm/bitcoinjs-lib-browser@5.1.7/bitcoinjs.min.js" -o bitcoinjs.min.js
   ```

3. Open the extensions page in Chrome or Brave, turn on Developer mode, and choose Load unpacked.
4. Unzip first if you downloaded a zip. Select the folder that contains `manifest.json`, not the zip.
5. Open the popup, write the 12 words on paper, and set a password.

**Warning.** Development prototype. Do not use real funds. The 12 words are the backup. not your keys. not your coins.

## Chrome Web Store

The extension is prepared for store submission. See `STORE_READY.md` for the remaining manual steps (PNG icons, hosting the privacy policy, screenshots, and packaging). The privacy policy is in `privacy-policy.md`.

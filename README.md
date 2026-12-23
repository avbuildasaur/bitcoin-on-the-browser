# Bitcoin on the Browser

A browser-based Bitcoin wallet for people who make things. It is meant for tipping creators, receiving micropayments, and signing into webapps. Testnet for now. These are not real transactions yet.

The audience is the creative community: musicians, writers, artists, and the people who want to pay them without opening a custodial app.

## Vision

Creators should be able to share one receive code the way they share a link. A listener, reader, or fan pays. The coins land in a wallet the creator actually holds. Later, the same wallet should sign into webapps so a profile, a shop, or a tip jar can recognize you without a platform account.

Self-custody stays the rule. The 12 words are the wallet. A password only locks this browser. Nobody else holds the keys.

## What works today (v0.5, testnet)

- 12-word BIP39 backup, shown once. The on-chain address is BIP84 testnet `m/84'/1'/0'/0/0`.
- The words are encrypted on this device (AES-GCM). The password is not a backup.
- Signing stays in the extension background. The popup never holds the seed.
- An older single-key wallet is swept to the new address on save or unlock, then that key is deleted.
- Live balance from Blockstream, falling back to mempool.space.
- Receive view with address and QR.
- Send: the background fetches UTXOs, signs, and broadcasts. Fee is a fixed 1000 sats.
- A Lightning seed is derived at `m/535'/0'/0'` and kept in memory only while the wallet is unlocked. Nothing on the network uses it yet.
- A BOLT 12 tip jar builds a reusable `lno1` offer with a blinded path and no amount. Outside wallets cannot pay it yet.

## Where this is going

The next work is for creators, not for node operators.

1. An LSP, or another always-on Lightning partner, so a pinned tip-jar QR can actually be paid. The extension cannot be the node that stays online.
2. Mainnet, after the testnet flow is boring and safe.
3. Signing into webapps: a creator site or a fan page asks the wallet to prove who you are, and the wallet does it without giving up the seed.
4. Plain language all the way through. A musician should not have to learn derivation paths to get paid.

Dynamic fee estimation comes before real money. Lightning settlement does not happen inside this popup alone.

## Try it

1. Clone the repo.
2. Download the library (see GET_LIB.md):

   ```bash
   curl -sL "https://cdn.jsdelivr.net/npm/bitcoinjs-lib-browser@5.1.7/bitcoinjs.min.js" -o bitcoinjs.min.js
   ```

3. Load the folder unpacked at `chrome://extensions`.
4. Open the popup, write the 12 words on paper, and set a password.
5. Fund the address from a testnet faucet.
6. Open the popup again to refresh the balance.
7. Use Send to pay another testnet address.

**Warning.** Development prototype. Do not use real funds. The 12 words are the backup. Lose the words, lose the coins.

## Chrome Web Store

The extension is prepared for store submission. See `STORE_READY.md` for the remaining manual steps (PNG icons, hosting the privacy policy, screenshots, and packaging). The privacy policy is in `privacy-policy.md`.

# Bitcoin on the Browser

Self-custodial Bitcoin hot wallet Chrome/Brave extension (currently testnet focused).

## Current Features (v0.3)
- Generates a random native SegWit (p2wpkh) testnet address (`tb1q...`) on first launch
- Displays live balance from Blockstream, falling back to mempool.space
- Receive view with address + QR code
- **Full send**: Fetches UTXOs, builds + signs transaction (p2wpkh), broadcasts to testnet
- Self-custodial: private key (WIF) stored locally in extension storage
- UI styled after Bitcoin Wallet UI Kit

## How to test immediately
1. Clone the repo
2. Download the library (see GET_LIB.md):
   ```bash
   curl -sL "https://cdn.jsdelivr.net/npm/bitcoinjs-lib-browser@5.1.7/bitcoinjs.min.js" -o bitcoinjs.min.js
   ```
3. Load unpacked in `chrome://extensions`
4. Open the popup — note your address
5. Fund it from a testnet faucet
6. Click Refresh to see balance
7. Use Send to transfer sats to another testnet address

## Next steps
- BIP-39 seed + HD derivation (BIP84)
- Encrypted vault + password
- Dynamic fee estimation
- BOLT 12 offers

**Warning**: This is a development prototype. Keys are stored unencrypted for easy testing. Do not use with real funds. Fixed fee of 1000 sats is used for simplicity.

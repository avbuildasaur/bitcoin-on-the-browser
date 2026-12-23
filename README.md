# Bitcoin on the Browser

Self-custodial Bitcoin hot wallet Chrome/Brave extension (currently testnet focused).

## Current Features (v0.2)
- Generates a random native SegWit (BIP84-style) testnet address (`tb1q...`) on first launch
- Displays live balance from mempool.space testnet API
- Receive view with address + QR code
- Self-custodial: private key (WIF) stored locally in extension storage
- UI styled after Bitcoin Wallet UI Kit

## How to test immediately
1. Load unpacked in `chrome://extensions`
2. Open the popup — note your address
3. Fund it from a testnet faucet (search “bitcoin testnet faucet”)
4. Click Refresh to see balance

## Next steps
- Full send (UTXO fetch + PSBT signing + broadcast)
- BIP-39 seed + HD derivation (BIP84)
- Encrypted vault
- BOLT 12 offers

**Warning**: This is a development prototype. Keys are stored unencrypted for easy testing. Do not use with real funds.

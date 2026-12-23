# Bitcoin on the Browser

Self-custodial Bitcoin hot wallet as a Chrome/Brave extension.

## Features
- UI inspired by the [Bitcoin Wallet UI Kit](https://www.figma.com/community/file/916680391812923706/bitcoin-wallet-ui-kit-design-system) and Bitcoin Design Guide
- **BOLT 12** reusable offers as static QR codes / tip jars
  - Shareable receive address that doesn't expire
  - Blinded paths: QR does not reveal public key or IP address
  - Senders scan and pay any amount; funds arrive in your self-custodial wallet
- Self-custody: keys stay on device

## Current Status
Initial UI prototype. Full BOLT 12 requires a Lightning node (e.g. via LDK or remote node with proper privacy). On-chain Bitcoin HD wallet foundation ready for expansion.

## Development
1. Load unpacked in `chrome://extensions`
2. Enable Developer mode

## Privacy Notes
BOLT 12 offers use blinded paths so the static QR code does not expose the recipient's node identity or network location. Payments negotiate fresh invoices over onion messages.

Vires in numeris.

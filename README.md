# Bitcoin on the Browser

Bend it like Bitcoin is a match for two people. Kick a bitcoin with a friend. Winner takes all. First to 5.

The live page is [https://bitcoin-on-the-browser.grok.me/](https://bitcoin-on-the-browser.grok.me/). The wallet lives on that page. It is built on the [Wavelength SDK](https://wavelength.lightning.engineering/introduction/what-is-wavelength-sdk/) by Lightning Labs. Signet only. These are not real coins.

## How a match works

- Create or unlock a wallet in the page. The seed stays in the browser. A password only unlocks it on this device.
- If the wallet is short, the page shows a code for 10,000 signet sats. Scan it with a signet wallet. You stay on the page. A normal Bitcoin app will refuse the code.
- Lock the stake from that wallet, or lock with an empty wallet and scan a second code to pay the stake from a signet wallet on your phone.
- Or both players choose Play with no coins. The match starts, and nothing moves.
- When someone reaches 5, the winner is paid from the locks. A fee comes out of the lock.
- If a real lock never starts, it can be refunded after one hour.
- Open the live page in its own tab. The wallet needs the page to load on its own. A preview frame keeps it from starting.

**Warning.** Development prototype. Do not use real funds.

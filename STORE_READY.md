# Chrome Web Store readiness

## Required before upload

1. **Icons** (PNG, not SVG)
   - Create `icons/icon16.png`, `icons/icon48.png`, and `icons/icon128.png`
   - Simple Bitcoin orange (#F7931A) square with a white ₿ works well
   - You can export from the included `icons/icon.svg` or design your own

2. **Privacy policy URL**
   - Host `privacy-policy.md` (or convert to HTML) somewhere public
   - GitHub Pages on this repo works, or any static host
   - Paste the URL into the Chrome Web Store listing form

3. **Screenshots**
   - At least 1, recommended 3–5 of the popup (setup, balance, receive, tip jar, send)
   - 1280×800 or 640×400 PNG

4. **Package**
   - Ensure `bitcoinjs.min.js` is present (see GET_LIB.md)
   - Zip the extension folder so `manifest.json` is at the root of the zip
   - Do **not** include `.git`, `node_modules`, or markdown files that aren't needed

## Upload steps

1. Go to https://chrome.google.com/webstore/devconsole
2. Pay the $5 one-time developer fee if you haven't already
3. Click **New Item** and upload the zip
4. Fill in listing details (description is already good in the README)
5. Set privacy practices to emphasize local-only key storage
6. Submit for review

Brave users will see it in the Chrome Web Store once published.

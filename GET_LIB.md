# Required library

The extension needs the browser build of bitcoinjs-lib.

Download it and place as `bitcoinjs.min.js` in the extension root:

```bash
curl -sL "https://cdn.jsdelivr.net/npm/bitcoinjs-lib-browser@5.1.7/bitcoinjs.min.js" -o bitcoinjs.min.js
```

That build assigns `window.bitcoinjs` (not `window.bitcoin`). The popup accepts either name.

Then reload the extension in chrome://extensions.

This is a temporary step until we vendor the library properly.

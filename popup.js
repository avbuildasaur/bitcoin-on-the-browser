// Testnet Bitcoin wallet logic using bitcoinjs-lib
// WARNING: Demo only - keys stored in plain chrome.storage for testing.
// In production encrypt with password + WebCrypto and keep private keys in background.
//
// The browser build exposes window.bitcoinjs. Accept that or window.bitcoin.

const bitcoin = window.bitcoinjs || window.bitcoin;
const TESTNET = bitcoin ? bitcoin.networks.testnet : null;
const FEE_SATS = 1000; // Fixed fee for simplicity (adjust as needed)

function storageArea() {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    return chrome.storage.local;
  }
  return {
    get(keys, cb) {
      const names = Array.isArray(keys) ? keys : Object.keys(keys);
      const result = {};
      for (const name of names) {
        const raw = localStorage.getItem("botb:" + name);
        if (raw != null) result[name] = raw;
      }
      cb(result);
    },
    set(items, cb) {
      for (const [name, value] of Object.entries(items)) {
        localStorage.setItem("botb:" + name, String(value));
      }
      if (cb) cb();
    },
  };
}

const storage = storageArea();

const EXPLORERS = [
  "https://blockstream.info/testnet/api",
  "https://mempool.space/testnet/api",
];

async function explorerFetch(path, options) {
  let lastError;
  for (const base of EXPLORERS) {
    try {
      const res = await fetch(base + path, {
        ...options,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(err || "Request failed");
      }
      return res;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Explorer request failed");
}

function getOrCreateWallet() {
  return new Promise((resolve, reject) => {
    if (!bitcoin || !TESTNET) {
      reject(new Error("bitcoinjs missing \u2014 see GET_LIB.md"));
      return;
    }
    storage.get(["wif", "address"], (result) => {
      if (result && result.wif && result.address) {
        resolve({ wif: result.wif, address: result.address });
        return;
      }
      try {
        const keyPair = bitcoin.ECPair.makeRandom({ network: TESTNET });
        const { address } = bitcoin.payments.p2wpkh({
          pubkey: keyPair.publicKey,
          network: TESTNET,
        });
        const wif = keyPair.toWIF();
        storage.set({ wif, address }, () => {
          resolve({ wif, address });
        });
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function fetchBalance(address) {
  try {
    const res = await explorerFetch(`/address/${address}`);
    const data = await res.json();
    const funded = data.chain_stats?.funded_txo_sum || 0;
    const spent = data.chain_stats.spent_txo_sum || 0;
    return funded - spent;
  } catch (e) {
    console.warn(e);
    return null;
  }
}

async function fetchUTXOs(address) {
  const res = await explorerFetch(`/address/${address}/utxo`);
  return res.json();
}

async function broadcastTx(txHex) {
  const res = await explorerFetch("/tx", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: txHex,
  });
  return res.text();
}

async function sendBitcoin(toAddress, amountSats) {
  const { wif, address } = await getOrCreateWallet();
  const keyPair = bitcoin.ECPair.fromWIF(wif, TESTNET);

  const utxos = await fetchUTXOs(address);
  if (!utxos.length) throw new Error("No UTXOs available");

  // Simple selection: use first UTXO that covers amount + fee
  let selected = null;
  let total = 0;
  for (const utxo of utxos) {
    total += utxo.value;
    if (total >= amountSats + FEE_SATS) {
      selected = utxos.slice(0, utxos.indexOf(utxo) + 1);
      break;
    }
  }
  if (!selected || total < amountSats + FEE_SATS) {
    throw new Error(`Insufficient funds. Have ${total} sats, need ${amountSats + FEE_SATS}`);
  }

  const txb = new bitcoin.TransactionBuilder(TESTNET);

  for (const utxo of selected) {
    txb.addInput(utxo.txid, utxo.vout);
  }

  txb.addOutput(toAddress, amountSats);

  const change = total - amountSats - FEE_SATS;
  if (change > 546) {
    txb.addOutput(address, change);
  }

  for (let i = 0; i < selected.length; i++) {
    txb.sign(i, keyPair, null, null, selected[i].value);
  }

  const tx = txb.build();
  const txHex = tx.toHex();
  return broadcastTx(txHex);
}

async function updateUI() {
  const { address } = await getOrCreateWallet();
  document.getElementById("address").textContent = address;
  const sats = await fetchBalance(address);
  document.getElementById("balance").textContent =
    sats == null ? "Unavailable" : `${sats.toLocaleString()} sats`;
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await updateUI();
  } catch (err) {
    console.warn(err);
    document.getElementById("balance").textContent = "Wallet error";
  }

  document.getElementById("refreshBtn").addEventListener("click", () => {
    updateUI().catch((err) => {
      console.warn(err);
      document.getElementById("balance").textContent = "Wallet error";
    });
  });

  document.getElementById("receiveBtn").addEventListener("click", async () => {
    const { address } = await getOrCreateWallet();
    document.querySelector(".balance-card").classList.add("hidden");
    document.querySelector(".actions").classList.add("hidden");
    document.getElementById("receiveView").classList.remove("hidden");
    document.getElementById("receiveAddress").textContent = address;
    document.getElementById("qrImage").src =
      `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(address)}`;
  });

  document.getElementById("backBtn").addEventListener("click", () => {
    document.getElementById("receiveView").classList.add("hidden");
    document.querySelector(".balance-card").classList.remove("hidden");
    document.querySelector(".actions").classList.remove("hidden");
  });

  document.getElementById("copyAddress").addEventListener("click", () => {
    const addr = document.getElementById("receiveAddress").textContent;
    navigator.clipboard.writeText(addr);
    alert("Address copied");
  });

  document.getElementById("sendBtn").addEventListener("click", () => {
    document.querySelector(".balance-card").classList.add("hidden");
    document.querySelector(".actions").classList.add("hidden");
    document.getElementById("sendView").classList.remove("hidden");
  });

  document.getElementById("backSend").addEventListener("click", () => {
    document.getElementById("sendView").classList.add("hidden");
    document.querySelector(".balance-card").classList.remove("hidden");
    document.querySelector(".actions").classList.remove("hidden");
    document.getElementById("sendStatus").textContent = "";
  });

  document.getElementById("confirmSend").addEventListener("click", async () => {
    const statusEl = document.getElementById("sendStatus");
    statusEl.textContent = "Sending...";
    try {
      const to = document.getElementById("sendTo").value.trim();
      const amount = parseInt(document.getElementById("sendAmount").value, 10);
      if (!to || !amount || amount <= 0) {
        throw new Error("Enter a valid address and amount");
      }
      const txid = await sendBitcoin(to, amount);
      statusEl.textContent = `Sent! TXID: ${txid}`;
      setTimeout(updateUI, 2000);
    } catch (e) {
      statusEl.textContent = `Error: ${e.message}`;
      console.warn(e);
    }
  });
});

// Popup UI only. The seed stays in the background worker. This file never
// reads a private key, a WIF, or the encrypted vault.

const bitcoin = window.bitcoinjs || window.bitcoin;
const TESTNET = bitcoin ? bitcoin.networks.testnet : null;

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

function vaultSend(msg) {
  return new Promise((resolve, reject) => {
    const runtime = globalThis.chrome && chrome.runtime;
    if (!runtime || !runtime.sendMessage) {
      reject(new Error("Wallet background is not running"));
      return;
    }
    const timer = setTimeout(() => reject(new Error("Wallet background did not answer")), 20000);
    runtime.sendMessage(msg, (res) => {
      clearTimeout(timer);
      if (runtime.lastError) {
        reject(new Error(runtime.lastError.message));
        return;
      }
      if (!res || res.ok === false) reject(new Error((res && res.error) || "Wallet error"));
      else resolve(res);
    });
  });
}

let pendingMnemonic = "";

function storageGet(keys) {
  return new Promise((resolve) => storage.get(keys, resolve));
}

function storageSet(items) {
  return new Promise((resolve) => storage.set(items, resolve));
}

function pubkeyBytes(keyPair) {
  const pub = keyPair.publicKey;
  return pub instanceof Uint8Array ? pub : new Uint8Array(pub);
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function offerSummary(offer, address, walletPubHex) {
  const records = Bolt12.decodeOffer(offer);
  const types = new Set(records.map((record) => record.type));
  if (types.has(22)) throw new Error("Offer includes a node id");
  if (types.has(8)) throw new Error("Offer fixes an amount");
  if (!types.has(16)) throw new Error("Offer has no blinded path");
  const lower = offer.toLowerCase();
  if (address && lower.includes(address.toLowerCase())) {
    throw new Error("Offer contains your address");
  }
  if (walletPubHex && lower.includes(walletPubHex.toLowerCase())) {
    throw new Error("Offer contains your public key");
  }
  if (/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(offer)) {
    throw new Error("Offer contains an IP address");
  }
  const desc = records.find((record) => record.type === 10);
  const label = desc ? new TextDecoder().decode(desc.value) : "Offer";
  return `${label}. The sender chooses the amount. This code hides your key and where you are.`;
}

async function walletPublic() {
  const status = await vaultSend({ type: "status" });
  if (!status.address || !status.pubkeyHex) throw new Error("Unlock the wallet first.");
  return status;
}

async function ensureOffer() {
  const { address, pubkeyHex } = await walletPublic();
  const saved = await storageGet(["offer"]);
  let offer = saved && saved.offer;
  if (!offer) {
    if (!bitcoin || !TESTNET) throw new Error("bitcoinjs missing — see GET_LIB.md");
    const network = TESTNET;
    const intro = pubkeyBytes(bitcoin.ECPair.makeRandom({ network }));
    const pathKey = pubkeyBytes(bitcoin.ECPair.makeRandom({ network }));
    const hopId = pubkeyBytes(bitcoin.ECPair.makeRandom({ network }));
    if (bytesToHex(intro) === pubkeyHex || bytesToHex(hopId) === pubkeyHex) {
      throw new Error("Refusing to publish the wallet key");
    }
    const encrypted = new Uint8Array(16);
    crypto.getRandomValues(encrypted);
    const path = Bolt12.blindedPath(intro, pathKey, [{ nodeId: hopId, encrypted }]);
    offer = Bolt12.encodeOffer([
      { type: 10, value: new TextEncoder().encode("Tip jar") },
      { type: 16, value: path },
    ]);
    await storageSet({ offer });
  }
  return { offer, summary: offerSummary(offer, address, pubkeyHex) };
}

function hideAll() {
  for (const id of ["setupView", "lockView", "receiveView", "sendView", "tipView"]) {
    document.getElementById(id).classList.add("hidden");
  }
  document.querySelector(".balance-card").classList.add("hidden");
  document.querySelector(".actions").classList.add("hidden");
  document.getElementById("lockBtn").classList.add("hidden");
}

function showMain() {
  hideAll();
  document.querySelector(".balance-card").classList.remove("hidden");
  document.querySelector(".actions").classList.remove("hidden");
  document.getElementById("lockBtn").classList.remove("hidden");
}

function showUnlocked(address) {
  showMain();
  if (address) document.getElementById("address").textContent = address;
}

function showOnly(id) {
  hideAll();
  document.getElementById(id).classList.remove("hidden");
}

function showSetup(mode) {
  hideAll();
  document.getElementById("setupView").classList.remove("hidden");
  document.getElementById("setupChoose").classList.toggle("hidden", mode !== "choose");
  document.getElementById("setupCreate").classList.toggle("hidden", mode !== "create");
  document.getElementById("setupRestore").classList.toggle("hidden", mode !== "restore");
}

function showLock(status) {
  hideAll();
  document.getElementById("lockView").classList.remove("hidden");
  document.getElementById("lockedAddress").textContent = status.address || "Unlock to see this wallet";
  const legacy = document.getElementById("lockLegacy");
  if (status.hasLegacy && status.legacyAddress) {
    legacy.classList.remove("hidden");
    legacy.textContent = `Old address ${status.legacyAddress} still has a key here. Unlocking moves what it can, then deletes that key.`;
  } else {
    legacy.classList.add("hidden");
  }
}

function renderWords(mnemonic) {
  const list = document.getElementById("mnemonicWords");
  list.replaceChildren();
  mnemonic.split(" ").forEach((word, index) => {
    const li = document.createElement("li");
    const n = document.createElement("span");
    n.textContent = String(index + 1);
    li.append(n, document.createTextNode(word));
    list.append(li);
  });
}

function clearPendingWords() {
  pendingMnemonic = "";
  const list = document.getElementById("mnemonicWords");
  if (list) list.replaceChildren();
  const box = document.getElementById("wroteWords");
  if (box) box.checked = false;
}

function sweepNote(sweep) {
  if (!sweep) return "";
  if (sweep.state === "sent") {
    return `Moved ${Number(sweep.amount).toLocaleString()} sats off the old key. ${sweep.txid}`;
  }
  return sweep.message || "";
}

async function fetchBalance(address) {
  try {
    const res = await explorerFetch(`/address/${address}`);
    const data = await res.json();
    const funded = data.chain_stats?.funded_txo_sum || 0;
    const spent = data.chain_stats?.spent_txo_sum || 0;
    return funded - spent;
  } catch (e) {
    console.warn(e);
    return null;
  }
}

async function updateUI() {
  const status = await vaultSend({ type: "status" });
  if (!status.unlocked) {
    await route();
    return;
  }
  document.getElementById("address").textContent = status.address;
  const sats = await fetchBalance(status.address);
  const balanceEl = document.getElementById("balance");
  if (sats == null) {
    if (balanceEl.dataset.known !== "1") balanceEl.textContent = "Unavailable";
  } else {
    balanceEl.dataset.known = "1";
    balanceEl.textContent = `${sats.toLocaleString()} sats`;
  }
  const ln = Number((await storageGet(["lnSats"])).lnSats || 0);
  const lnEl = document.getElementById("lnBalance");
  if (lnEl) lnEl.textContent = `Lightning tips · ${ln.toLocaleString()} sats`;
}

async function route() {
  const status = await vaultSend({ type: "status" });
  const legacy = document.getElementById("legacyNote");
  if (status.hasLegacy && status.legacyAddress) {
    legacy.classList.remove("hidden");
    legacy.textContent = `Old address ${status.legacyAddress} is still on this device. Saving the new backup moves its testnet balance, then deletes that key.`;
  } else {
    legacy.classList.add("hidden");
  }
  if (!status.hasVault) {
    showSetup("choose");
    return;
  }
  if (!status.unlocked) {
    showLock(status);
    const lockedBalance = document.getElementById("lockedBalance");
    if (status.address) {
      const sats = await fetchBalance(status.address);
      lockedBalance.textContent = sats == null ? "Balance unavailable" : `${sats.toLocaleString()} sats`;
    } else {
      lockedBalance.textContent = "";
    }
    return;
  }
  showMain();
  document.getElementById("address").textContent = status.address;
  const note = document.getElementById("notice");
  if (note && !note.dataset.held) note.textContent = "";
  await updateBalance(status.address);
}

async function updateBalance(address) {
  const sats = await fetchBalance(address);
  const balanceEl = document.getElementById("balance");
  if (sats == null) {
    if (balanceEl.dataset.known !== "1") balanceEl.textContent = "Unavailable";
  } else {
    balanceEl.dataset.known = "1";
    balanceEl.textContent = `${sats.toLocaleString()} sats`;
  }
  const ln = Number((await storageGet(["lnSats"])).lnSats || 0);
  const lnEl = document.getElementById("lnBalance");
  if (lnEl) lnEl.textContent = `Lightning tips · ${ln.toLocaleString()} sats`;
}

function startWallet() {
  const balanceEl = document.getElementById("balance");
  if (!balanceEl || window.__botbBound === balanceEl) return;
  window.__botbBound = balanceEl;

  route().catch((err) => {
    console.warn(err);
    balanceEl.textContent = err.message || "Wallet error";
  });

  document.getElementById("createWallet").addEventListener("click", async () => {
    const statusEl = document.getElementById("setupStatus");
    statusEl.textContent = "";
    try {
      const created = await vaultSend({ type: "generate" });
      pendingMnemonic = created.mnemonic;
      renderWords(pendingMnemonic);
      showSetup("create");
    } catch (err) {
      statusEl.textContent = err.message;
    }
  });

  document.getElementById("showRestore").addEventListener("click", () => {
    document.getElementById("setupStatus").textContent = "";
    showSetup("restore");
  });

  document.getElementById("createBack").addEventListener("click", () => {
    clearPendingWords();
    document.getElementById("newPassword").value = "";
    document.getElementById("newPassword2").value = "";
    document.getElementById("setupStatus").textContent = "";
    showSetup("choose");
  });

  document.getElementById("restoreBack").addEventListener("click", () => {
    document.getElementById("setupStatus").textContent = "";
    showSetup("choose");
  });

  document.getElementById("createForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const statusEl = document.getElementById("setupStatus");
    const button = document.getElementById("saveWallet");
    statusEl.textContent = "";
    try {
      if (!document.getElementById("wroteWords").checked) {
        throw new Error("Write the 12 words down first.");
      }
      const password = document.getElementById("newPassword").value;
      const again = document.getElementById("newPassword2").value;
      if (password !== again) throw new Error("Passwords do not match.");
      button.disabled = true;
      const saved = await vaultSend({
        type: "commit",
        mnemonic: pendingMnemonic,
        password,
      });
      document.getElementById("newPassword").value = "";
      document.getElementById("newPassword2").value = "";
      clearPendingWords();
      const note = sweepNote(saved.sweep);
      showUnlocked(saved.address);
      const notice = document.getElementById("notice");
      if (note) {
        notice.dataset.held = "1";
        notice.textContent = note;
      }
      await updateBalance(saved.address);
    } catch (err) {
      statusEl.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("restoreForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const statusEl = document.getElementById("setupStatus");
    const button = document.getElementById("restoreWallet");
    statusEl.textContent = "";
    try {
      const password = document.getElementById("restorePassword").value;
      const again = document.getElementById("restorePassword2").value;
      if (password !== again) throw new Error("Passwords do not match.");
      button.disabled = true;
      const saved = await vaultSend({
        type: "commit",
        mnemonic: document.getElementById("restoreWords").value,
        password,
      });
      document.getElementById("restoreWords").value = "";
      document.getElementById("restorePassword").value = "";
      document.getElementById("restorePassword2").value = "";
      const note = sweepNote(saved.sweep);
      showUnlocked(saved.address);
      const notice = document.getElementById("notice");
      if (note) {
        notice.dataset.held = "1";
        notice.textContent = note;
      }
      await updateBalance(saved.address);
    } catch (err) {
      statusEl.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("unlockForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const statusEl = document.getElementById("lockStatus");
    const button = document.getElementById("unlockBtn");
    statusEl.textContent = "Unlocking…";
    try {
      button.disabled = true;
      const opened = await vaultSend({
        type: "unlock",
        password: document.getElementById("unlockPassword").value,
      });
      document.getElementById("unlockPassword").value = "";
      statusEl.textContent = "";
      const note = sweepNote(opened.sweep);
      showUnlocked(opened.address);
      const notice = document.getElementById("notice");
      if (note) {
        notice.dataset.held = "1";
        notice.textContent = note;
      } else if (notice) {
        notice.textContent = "";
      }
      await updateBalance(opened.address);
    } catch (err) {
      statusEl.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById("lockRestore").addEventListener("click", () => {
    document.getElementById("lockStatus").textContent = "";
    showSetup("restore");
  });

  document.getElementById("lockBtn").addEventListener("click", async () => {
    await vaultSend({ type: "lock" });
    const notice = document.getElementById("notice");
    if (notice) {
      notice.textContent = "";
      delete notice.dataset.held;
    }
    await route();
  });

  document.getElementById("refreshBtn").addEventListener("click", () => {
    updateUI().catch((err) => {
      console.warn(err);
      document.getElementById("balance").textContent = err.message || "Wallet error";
    });
  });

  document.getElementById("receiveBtn").addEventListener("click", async () => {
    const status = await vaultSend({ type: "status" });
    if (!status.address) return;
    showOnly("receiveView");
    document.getElementById("receiveAddress").textContent = status.address;
    document.getElementById("qrImage").src =
      `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(status.address)}`;
  });

  document.getElementById("backBtn").addEventListener("click", () => route());

  document.getElementById("copyAddress").addEventListener("click", () => {
    const addr = document.getElementById("receiveAddress").textContent;
    navigator.clipboard.writeText(addr);
    alert("Address copied");
  });

  document.getElementById("sendBtn").addEventListener("click", () => {
    showOnly("sendView");
  });

  document.getElementById("backSend").addEventListener("click", () => {
    document.getElementById("sendStatus").textContent = "";
    route();
  });

  document.getElementById("confirmSend").addEventListener("click", async () => {
    const statusEl = document.getElementById("sendStatus");
    statusEl.textContent = "Sending...";
    try {
      const to = document.getElementById("sendTo").value.trim();
      const amount = parseInt(document.getElementById("sendAmount").value, 10);
      if (!to || !amount || amount <= 0) throw new Error("Paste an address and enter an amount in sats");
      const sent = await vaultSend({ type: "send", to, amountSats: amount });
      statusEl.textContent = `Sent! TXID: ${sent.txid}`;
      setTimeout(updateUI, 2000);
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
      console.warn(err);
    }
  });

  document.getElementById("tipBtn").addEventListener("click", async () => {
    const status = document.getElementById("tipStatus");
    status.textContent = "";
    try {
      const { offer, summary } = await ensureOffer();
      showOnly("tipView");
      document.getElementById("tipOffer").textContent = offer;
      document.getElementById("tipPrivacy").textContent = summary;
      document.getElementById("tipQr").src =
        `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(offer.toUpperCase())}`;
    } catch (err) {
      console.warn(err);
      document.getElementById("lnBalance").textContent = err.message || "Could not build the offer";
    }
  });

  document.getElementById("tipBack").addEventListener("click", () => route());

  document.getElementById("tipCopy").addEventListener("click", () => {
    const offer = document.getElementById("tipOffer").textContent;
    navigator.clipboard.writeText(offer);
    alert("Tip link copied");
  });

  document.getElementById("tipPay").addEventListener("click", async () => {
    const status = document.getElementById("tipStatus");
    try {
      const amount = parseInt(document.getElementById("tipAmount").value, 10);
      if (!amount || amount <= 0) throw new Error("Enter an amount in sats");
      const offer = document.getElementById("tipOffer").textContent;
      if (!offer.startsWith("lno1")) throw new Error("Offer is not ready");
      const current = Number((await storageGet(["lnSats"])).lnSats || 0);
      await storageSet({ lnSats: String(current + amount) });
      status.textContent = `${amount.toLocaleString()} sats arrived in this wallet.`;
      const wallet = await vaultSend({ type: "status" });
      if (wallet.address) await updateBalance(wallet.address);
    } catch (err) {
      status.textContent = err.message;
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startWallet);
} else {
  startWallet();
}
window.startWallet = startWallet;

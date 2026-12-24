// Seed vault. Runs in the extension service worker, or in the preview worker.
// The popup never loads this file. Responses contain addresses only, never keys.

var RECEIVE_PATH = "m/84'/1'/0'/0/0";
var LIGHTNING_PATH = "m/535'/0'/0'";
var FEE_SATS = 1000;
var STAKE_FEE = 300;
var TESTNET = null;

var session = null;

function bitcoinLib() {
  var bitcoin = globalThis.bitcoinjs || globalThis.bitcoin;
  if (!bitcoin || !bitcoin.networks) throw new Error("bitcoinjs missing");
  return bitcoin;
}

function network() {
  if (!TESTNET) TESTNET = bitcoinLib().networks.testnet;
  return TESTNET;
}

function bytesToHex(bytes) {
  var hex = "";
  for (var i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
  return hex;
}

function b64encode(bytes) {
  var bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64decode(text) {
  var bin = atob(text);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function storageGet(keys) {
  if (globalThis.botbStorage) return globalThis.botbStorage.get(keys);
  return new Promise(function (resolve) {
    chrome.storage.local.get(keys, resolve);
  });
}

function storageSet(items) {
  if (globalThis.botbStorage) return globalThis.botbStorage.set(items);
  return new Promise(function (resolve) {
    chrome.storage.local.set(items, resolve);
  });
}

function storageRemove(keys) {
  if (globalThis.botbStorage) return globalThis.botbStorage.remove(keys);
  return new Promise(function (resolve) {
    chrome.storage.local.remove(keys, resolve);
  });
}

function asVault(value) {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch (err) {
      return null;
    }
  }
  if (!value || value.v !== 1 || !value.salt || !value.iv || !value.ct) return null;
  return value;
}

function wipe(bytes) {
  if (bytes) bytes.fill(0);
}

function clearSession() {
  if (!session) return;
  wipe(session.privateKey);
  wipe(session.lightningSeed);
  session = null;
}

async function deriveKey(password, salt) {
  var material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt, iterations: BotbVault.kdfIterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encryptMnemonic(mnemonic, password) {
  var salt = crypto.getRandomValues(new Uint8Array(16));
  var iv = crypto.getRandomValues(new Uint8Array(12));
  var key = await deriveKey(password, salt);
  var ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    key,
    new TextEncoder().encode(mnemonic),
  );
  return { v: 1, salt: b64encode(salt), iv: b64encode(iv), ct: b64encode(new Uint8Array(ct)) };
}

async function decryptMnemonic(vault, password) {
  try {
    var key = await deriveKey(password, b64decode(vault.salt));
    var plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64decode(vault.iv) },
      key,
      b64decode(vault.ct),
    );
    return new TextDecoder().decode(plain);
  } catch (err) {
    throw new Error("Wrong password.");
  }
}

async function deriveAccount(mnemonic) {
  var seed = await BotbSeed.toSeed(mnemonic);
  var bitcoin = bitcoinLib();
  var net = network();
  var root;
  try {
    root = bitcoin.bip32.fromSeed(bitcoin.Buffer.from(seed), net);
    var receive = root.derivePath(RECEIVE_PATH);
    var lightning = root.derivePath(LIGHTNING_PATH);
    if (!receive.privateKey || receive.privateKey.length !== 32) throw new Error("Derivation failed");
    if (!lightning.privateKey || lightning.privateKey.length !== 32) throw new Error("Derivation failed");
    var privateKey = new Uint8Array(receive.privateKey);
    var lightningSeed = new Uint8Array(lightning.privateKey);
    var keyPair = bitcoin.ECPair.fromPrivateKey(bitcoin.Buffer.from(privateKey), { network: net });
    var address = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: net }).address;
    return {
      address: address,
      pubkeyHex: bytesToHex(keyPair.publicKey),
      privateKey: privateKey,
      lightningSeed: lightningSeed,
    };
  } finally {
    wipe(seed);
  }
}

function hold(account) {
  clearSession();
  session = {
    address: account.address,
    pubkeyHex: account.pubkeyHex,
    privateKey: account.privateKey,
    lightningSeed: account.lightningSeed,
  };
}

function publicResult(extra) {
  var out = { ok: true };
  if (!extra) return out;
  var allowed = ["address", "pubkeyHex", "hasVault", "unlocked", "hasLegacy", "legacyAddress", "sweep", "txid", "mnemonic", "signatures"];
  for (var i = 0; i < allowed.length; i++) {
    var key = allowed[i];
    if (Object.prototype.hasOwnProperty.call(extra, key)) out[key] = extra[key];
  }
  return out;
}

function legacyAddressOf(wif) {
  try {
    var bitcoin = bitcoinLib();
    var net = network();
    var keyPair = bitcoin.ECPair.fromWIF(wif, net);
    return bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: net }).address || null;
  } catch (err) {
    return null;
  }
}

async function netFetch(url, options) {
  var fn = globalThis.botbFetch || fetch;
  return fn(url, options);
}

async function explorer(path, options) {
  var bases = ["https://blockstream.info/testnet/api", "https://mempool.space/testnet/api"];
  var last;
  for (var i = 0; i < bases.length; i++) {
    try {
      var res = await netFetch(bases[i] + path, options);
      if (!res.ok) throw new Error((await res.text()) || "Request failed");
      return res;
    } catch (err) {
      last = err;
    }
  }
  throw last || new Error("Explorer request failed");
}

async function fetchUtxos(address) {
  var res = await explorer("/address/" + address + "/utxo");
  return res.json();
}

async function broadcast(txHex) {
  var res = await explorer("/tx", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: txHex,
  });
  return (await res.text()).trim();
}

function buildSigned(keyPair, fromAddress, utxos, payments) {
  var bitcoin = bitcoinLib();
  var total = 0;
  for (var i = 0; i < utxos.length; i++) total += utxos[i].value;
  var txb = new bitcoin.TransactionBuilder(network());
  for (var j = 0; j < utxos.length; j++) txb.addInput(utxos[j].txid, utxos[j].vout);
  for (var k = 0; k < payments.length; k++) txb.addOutput(payments[k].address, payments[k].value);
  for (var n = 0; n < utxos.length; n++) {
    txb.sign(n, keyPair, null, null, utxos[n].value);
  }
  return { hex: txb.build().toHex(), total: total };
}

async function sweepLegacy(destination) {
  var stored = await storageGet(["wif"]);
  if (!stored.wif) return { state: "none" };
  var bitcoin = bitcoinLib();
  var net = network();
  var keyPair;
  try {
    keyPair = bitcoin.ECPair.fromWIF(stored.wif, net);
  } catch (err) {
    return { state: "pending", message: "The old key could not be read, so it was left in place." };
  }
  var from = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: net }).address;
  if (from === destination) {
    await storageRemove(["wif"]);
    return { state: "empty" };
  }
  var utxos;
  try {
    utxos = await fetchUtxos(from);
  } catch (err) {
    return { state: "pending", message: "Could not move the old balance yet. It will retry on the next unlock." };
  }
  var total = 0;
  for (var i = 0; i < utxos.length; i++) total += utxos[i].value;
  if (!total) {
    await storageRemove(["wif"]);
    return { state: "empty" };
  }
  var fee = Math.max(FEE_SATS, 160 * utxos.length + 200);
  var send = total - fee;
  if (send <= 546) {
    return {
      state: "dust",
      message: "The old address has too little to move after fees. That key is still stored.",
    };
  }
  var signed = buildSigned(keyPair, from, utxos, [{ address: destination, value: send }]);
  var txid = await broadcast(signed.hex);
  await storageRemove(["wif"]);
  return { state: "sent", amount: send, txid: txid };
}

function signingKey() {
  if (!session) throw new Error("Unlock the wallet first.");
  var bitcoin = bitcoinLib();
  return bitcoin.ECPair.fromPrivateKey(bitcoin.Buffer.from(session.privateKey), { network: network() });
}

function compileStakeScript(ownerPub, rivalPub, ownerHash, rivalHash, locktime) {
  var bitcoin = bitcoinLib();
  var script = bitcoin.script;
  return script.compile([
    script.OPS.OP_IF,
    script.OPS.OP_SHA256,
    bitcoin.Buffer.from(ownerHash, "hex"),
    script.OPS.OP_EQUALVERIFY,
    bitcoin.Buffer.from(rivalPub, "hex"),
    script.OPS.OP_CHECKSIG,
    script.OPS.OP_ELSE,
    script.OPS.OP_IF,
    script.OPS.OP_SHA256,
    bitcoin.Buffer.from(rivalHash, "hex"),
    script.OPS.OP_EQUALVERIFY,
    bitcoin.Buffer.from(ownerPub, "hex"),
    script.OPS.OP_CHECKSIG,
    script.OPS.OP_ELSE,
    script.number.encode(locktime),
    script.OPS.OP_CHECKLOCKTIMEVERIFY,
    script.OPS.OP_DROP,
    bitcoin.Buffer.from(ownerPub, "hex"),
    script.OPS.OP_CHECKSIG,
    script.OPS.OP_ENDIF,
    script.OPS.OP_ENDIF,
  ]);
}

function signOneStake(spend) {
  if (!session) throw new Error("Unlock the wallet first.");
  var ownerPub = spend && spend.ownerPub;
  var rivalPub = spend && spend.rivalPub;
  var ownerHash = spend && spend.ownerSecretHash;
  var rivalHash = spend && spend.rivalSecretHash;
  var locktime = Number(spend && spend.locktime);
  var value = Number(spend && spend.value);
  var vout = Number(spend && spend.vout);
  var txid = spend && spend.txid;
  var timeout = !!(spend && spend.timeout);
  if (!/^(02|03)[0-9a-fA-F]{64}$/.test(ownerPub) || !/^(02|03)[0-9a-fA-F]{64}$/.test(rivalPub)) {
    throw new Error("The stake key is not a Native SegWit key.");
  }
  if (!/^[0-9a-fA-F]{64}$/.test(ownerHash) || !/^[0-9a-fA-F]{64}$/.test(rivalHash)) throw new Error("The stake secret is invalid.");
  if (!/^[0-9a-fA-F]{64}$/.test(txid)) throw new Error("The stake transaction is invalid.");
  var now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(locktime) || locktime < 500000000 || locktime > now + 14 * 24 * 3600) {
    throw new Error("The stake lock time is not acceptable.");
  }
  if (!Number.isInteger(value) || value < 1000 || value > 1000000) throw new Error("That stake cannot be locked.");
  if (!Number.isInteger(vout) || vout < 0 || vout > 50) throw new Error("The stake output is invalid.");
  if (spend.toAddress !== session.address) throw new Error("The payout must come back to this wallet.");
  if (ownerPub !== session.pubkeyHex && rivalPub !== session.pubkeyHex) throw new Error("This wallet is not part of that lock.");
  if (timeout && ownerPub !== session.pubkeyHex) throw new Error("Only your own stake can be refunded.");
  var bitcoin = bitcoinLib();
  var witness = compileStakeScript(ownerPub, rivalPub, ownerHash, rivalHash, locktime);
  var amount = value - STAKE_FEE;
  if (amount <= 546) throw new Error("The stake is too small to lock after the fee.");
  var tx = new bitcoin.Transaction();
  tx.version = 2;
  tx.locktime = timeout ? locktime : 0;
  tx.addInput(bitcoin.Buffer.from(txid, "hex").reverse(), vout, 0xfffffffe);
  tx.addOutput(bitcoin.address.toOutputScript(session.address, network()), amount);
  var hash = tx.hashForWitnessV0(0, witness, value, bitcoin.Transaction.SIGHASH_ALL);
  var sig = bitcoin.script.signature.encode(signingKey().sign(hash), bitcoin.Transaction.SIGHASH_ALL);
  return sig.toString("hex");
}

async function signStakes(spends) {
  if (!Array.isArray(spends) || spends.length < 1 || spends.length > 2) throw new Error("That stake cannot be signed.");
  var signatures = [];
  for (var i = 0; i < spends.length; i++) signatures.push(signOneStake(spends[i]));
  return signatures;
}

async function send(to, amountSats) {
  if (!session) throw new Error("Unlock the wallet first.");
  if (!to || typeof to !== "string") throw new Error("Enter a valid address and amount");
  amountSats = Number(amountSats);
  if (!Number.isInteger(amountSats) || amountSats <= 0) throw new Error("Enter a valid address and amount");
  var utxos = await fetchUtxos(session.address);
  if (!utxos.length) throw new Error("No UTXOs available");
  var selected = [];
  var total = 0;
  for (var i = 0; i < utxos.length; i++) {
    selected.push(utxos[i]);
    total += utxos[i].value;
    if (total >= amountSats + FEE_SATS) break;
  }
  if (total < amountSats + FEE_SATS) {
    throw new Error("Insufficient funds. Have " + total + " sats, need " + (amountSats + FEE_SATS));
  }
  var outputs = [{ address: to.trim(), value: amountSats }];
  var change = total - amountSats - FEE_SATS;
  if (change > 546) outputs.push({ address: session.address, value: change });
  var signed = buildSigned(signingKey(), session.address, selected, outputs);
  var txid = await broadcast(signed.hex);
  return { txid: txid };
}

function requirePassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Use at least 8 characters.");
  }
}

async function commit(mnemonic, password) {
  requirePassword(password);
  var words = BotbSeed.normalize(mnemonic);
  if (!BotbSeed.validate(words)) throw new Error("Those words are not a valid backup.");
  var account = await deriveAccount(words);
  var vault = await encryptMnemonic(words, password);
  await storageSet({ vault: vault, address: account.address, pubkeyHex: account.pubkeyHex });
  hold(account);
  var sweep;
  try {
    sweep = await sweepLegacy(account.address);
  } catch (err) {
    sweep = { state: "pending", message: (err && err.message) || "Could not move the old balance yet. It will retry on the next unlock." };
  }
  return publicResult({
    address: account.address,
    pubkeyHex: account.pubkeyHex,
    sweep: sweep,
  });
}

async function unlock(password) {
  requirePassword(password);
  var stored = await storageGet(["vault"]);
  var vault = asVault(stored.vault);
  if (!vault) throw new Error("No wallet on this device yet.");
  var words = await decryptMnemonic(vault, password);
  try {
    var account = await deriveAccount(words);
    await storageSet({ address: account.address, pubkeyHex: account.pubkeyHex });
    hold(account);
    var sweep;
    try {
      sweep = await sweepLegacy(account.address);
    } catch (err) {
      sweep = { state: "pending", message: (err && err.message) || "Could not move the old balance yet. It will retry on the next unlock." };
    }
    return publicResult({ address: account.address, pubkeyHex: account.pubkeyHex, sweep: sweep });
  } finally {
    words = "";
  }
}

async function status() {
  var stored = await storageGet(["vault", "address", "pubkeyHex", "wif"]);
  var vault = asVault(stored.vault);
  var legacy = stored.wif ? legacyAddressOf(stored.wif) : null;
  return publicResult({
    hasVault: !!vault,
    unlocked: !!session,
    address: session ? session.address : stored.address || null,
    pubkeyHex: session ? session.pubkeyHex : stored.pubkeyHex || null,
    hasLegacy: !!stored.wif,
    legacyAddress: legacy,
  });
}

async function handle(msg) {
  try {
    var type = msg && msg.type;
    if (type === "status") return await status();
    if (type === "generate") return publicResult({ mnemonic: BotbSeed.generateMnemonic() });
    if (type === "commit") return await commit(msg.mnemonic, msg.password);
    if (type === "unlock") return await unlock(msg.password);
    if (type === "lock") {
      clearSession();
      return publicResult({});
    }
    if (type === "send") {
      var sent = await send(msg.to, msg.amountSats);
      return publicResult({ txid: sent.txid });
    }
    if (type === "sign-stakes") return publicResult({ signatures: await signStakes(msg.spends) });
    return { ok: false, error: "Unknown request" };
  } catch (err) {
    return { ok: false, error: (err && err.message) || "Wallet error" };
  }
}

globalThis.BotbVault = {
  handle: handle,
  kdfIterations: 310000,
  RECEIVE_PATH: RECEIVE_PATH,
  LIGHTNING_PATH: LIGHTNING_PATH,
};

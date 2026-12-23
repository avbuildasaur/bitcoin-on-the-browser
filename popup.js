// Testnet Bitcoin wallet logic using bitcoinjs-lib
// WARNING: Demo only - keys stored in plain chrome.storage for testing.
// In production encrypt with password + WebCrypto and keep private keys in background.

const bitcoin = window.bitcoin; // from bitcoinjs.min.js (browser build)

const TESTNET = bitcoin.networks.testnet;
const FEE_SATS = 1000; // Fixed fee for simplicity (adjust as needed)

async function getOrCreateWallet() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['wif', 'address'], (result) => {
      if (result.wif && result.address) {
        resolve({ wif: result.wif, address: result.address });
      } else {
        const keyPair = bitcoin.ECPair.makeRandom({ network: TESTNET });
        const { address } = bitcoin.payments.p2wpkh({
          pubkey: keyPair.publicKey,
          network: TESTNET
        });
        const wif = keyPair.toWIF();
        chrome.storage.local.set({ wif, address }, () => {
          resolve({ wif, address });
        });
      }
    });
  });
}

async function fetchBalance(address) {
  try {
    const res = await fetch(`https://mempool.space/testnet/api/address/${address}`);
    const data = await res.json();
    const funded = data.chain_stats?.funded_txo_sum || 0;
    const spent = data.chain_stats?.spent_txo_sum || 0;
    return funded - spent;
  } catch (e) {
    console.error(e);
    return 0;
  }
}

async function fetchUTXOs(address) {
  const res = await fetch(`https://mempool.space/testnet/api/address/${address}/utxo`);
  if (!res.ok) throw new Error('Failed to fetch UTXOs');
  return res.json();
}

async function broadcastTx(txHex) {
  const res = await fetch('https://mempool.space/testnet/api/tx', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: txHex
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || 'Broadcast failed');
  }
  return res.text(); // returns txid
}

async function sendBitcoin(toAddress, amountSats) {
  const { wif, address } = await getOrCreateWallet();
  const keyPair = bitcoin.ECPair.fromWIF(wif, TESTNET);

  const utxos = await fetchUTXOs(address);
  if (!utxos.length) throw new Error('No UTXOs available');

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

  // Add inputs
  for (const utxo of selected) {
    txb.addInput(utxo.txid, utxo.vout);
  }

  // Add output to recipient
  txb.addOutput(toAddress, amountSats);

  // Change output (back to our address)
  const change = total - amountSats - FEE_SATS;
  if (change > 546) { // dust limit
    txb.addOutput(address, change);
  }

  // Sign inputs (for p2wpkh, pass value as 5th arg)
  for (let i = 0; i < selected.length; i++) {
    txb.sign(i, keyPair, null, null, selected[i].value);
  }

  const tx = txb.build();
  const txHex = tx.toHex();
  const txid = await broadcastTx(txHex);
  return txid;
}

async function updateUI() {
  const { address } = await getOrCreateWallet();
  document.getElementById('address').textContent = address;
  const sats = await fetchBalance(address);
  document.getElementById('balance').textContent = `${sats.toLocaleString()} sats`;
}

document.addEventListener('DOMContentLoaded', async () => {
  await updateUI();

  document.getElementById('refreshBtn').addEventListener('click', updateUI);

  document.getElementById('receiveBtn').addEventListener('click', async () => {
    const { address } = await getOrCreateWallet();
    document.querySelector('.balance-card').classList.add('hidden');
    document.querySelector('.actions').classList.add('hidden');
    document.getElementById('receiveView').classList.remove('hidden');
    document.getElementById('receiveAddress').textContent = address;
    document.getElementById('qrImage').src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(address)}`;
  });

  document.getElementById('backBtn').addEventListener('click', () => {
    document.getElementById('receiveView').classList.add('hidden');
    document.querySelector('.balance-card').classList.remove('hidden');
    document.querySelector('.actions').classList.remove('hidden');
  });

  document.getElementById('copyAddress').addEventListener('click', () => {
    const addr = document.getElementById('receiveAddress').textContent;
    navigator.clipboard.writeText(addr);
    alert('Address copied');
  });

  document.getElementById('sendBtn').addEventListener('click', () => {
    document.querySelector('.balance-card').classList.add('hidden');
    document.querySelector('.actions').classList.add('hidden');
    document.getElementById('sendView').classList.remove('hidden');
  });

  document.getElementById('backSend').addEventListener('click', () => {
    document.getElementById('sendView').classList.add('hidden');
    document.querySelector('.balance-card').classList.remove('hidden');
    document.querySelector('.actions').classList.remove('hidden');
    document.getElementById('sendStatus').textContent = '';
  });

  document.getElementById('confirmSend').addEventListener('click', async () => {
    const statusEl = document.getElementById('sendStatus');
    statusEl.textContent = 'Sending...';
    try {
      const to = document.getElementById('sendTo').value.trim();
      const amount = parseInt(document.getElementById('sendAmount').value, 10);
      if (!to || !amount || amount <= 0) {
        throw new Error('Enter a valid address and amount');
      }
      const txid = await sendBitcoin(to, amount);
      statusEl.textContent = `Sent! TXID: ${txid}`;
      setTimeout(updateUI, 2000);
    } catch (e) {
      statusEl.textContent = `Error: ${e.message}`;
      console.error(e);
    }
  });
});

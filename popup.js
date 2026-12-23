// Testnet Bitcoin wallet logic using bitcoinjs-lib
// WARNING: Demo only - keys stored in plain chrome.storage for testing.
// In production encrypt with password + WebCrypto and keep private keys in background.

const bitcoin = window.bitcoin; // from bitcoinjs.min.js (browser build)

const TESTNET = bitcoin.networks.testnet;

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
  });

  // Basic send placeholder - full signing to be expanded
  document.getElementById('confirmSend').addEventListener('click', () => {
    document.getElementById('sendStatus').textContent = 'Send logic ready for UTXO selection + signing. Fund address first via faucet.';
  });
});

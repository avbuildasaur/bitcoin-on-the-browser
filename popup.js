// Simple popup logic for Bitcoin wallet UI
// Based on Bitcoin Wallet UI Kit aesthetics

document.addEventListener('DOMContentLoaded', () => {
  const receiveBtn = document.getElementById('receiveBtn');
  const receiveView = document.getElementById('receiveView');
  const backBtn = document.getElementById('backBtn');
  const balanceEl = document.getElementById('balance');

  // Demo balance
  balanceEl.textContent = '21,000 sats';

  receiveBtn.addEventListener('click', () => {
    document.querySelector('.balance-card').classList.add('hidden');
    document.querySelector('.actions').classList.add('hidden');
    receiveView.classList.remove('hidden');
    // In production: generate real BOLT12 offer with blinded paths
    document.getElementById('offerText').textContent = 'lno1qgsq...example-offer-with-blinded-paths';
  });

  backBtn.addEventListener('click', () => {
    receiveView.classList.add('hidden');
    document.querySelector('.balance-card').classList.remove('hidden');
    document.querySelector('.actions').classList.remove('hidden');
  });

  document.getElementById('copyOffer').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('offerText').textContent);
    alert('Offer copied');
  });
});
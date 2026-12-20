// bridge.js runs in the isolated world. It passes requests from the page to the
// service worker, which the page itself cannot reach.
window.addEventListener('CG_REQUEST_ANALYSIS', async (event) => {
  const reply = (id, result) => window.dispatchEvent(
    new CustomEvent('CG_RESPONSE_READY', { detail: JSON.stringify({ id, result }) }),
  );
  let id;
  try {
    const request = JSON.parse(event.detail);
    id = request.id;
    const { guardianActive } = await chrome.storage.local.get('guardianActive');
    if (guardianActive === false) return reply(id, { disabled: true });
    reply(id, await chrome.runtime.sendMessage({ type: 'ANALYZE_TX_REMOTE', tx: request.tx }));
  } catch (err) {
    reply(id, { error: err.message, offline: true });
  }
});

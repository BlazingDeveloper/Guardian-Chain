// MV3 service worker. Calls the API on behalf of the page.
const API = 'http://localhost:3000';

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.type !== 'ANALYZE_TX_REMOTE') return false;
  fetch(`${API}/risk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tx: request.tx }),
  })
    .then((response) => response.json())
    .then(sendResponse)
    .catch((err) => sendResponse({ error: err.message, offline: true }));
  return true; // keep the channel open for the async reply
});

/**
 * Runtime API configuration for Qalbe Salim Telegram Mini App.
 * - When served directly from the Railway Node.js backend, same-origin API is used automatically.
 * - When hosted statically on GitHub Pages, set apiBaseUrl below (or pass ?api=https://<railway-domain>)
 *   after deploying the backend to Railway.
 * NEVER put secrets, Bot Tokens, or Owner IDs in this file.
 */
window.QS_CONFIG = Object.freeze({
  apiBaseUrl: '',
});

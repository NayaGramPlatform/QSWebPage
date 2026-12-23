/**
 * Server-side configuration loader.
 * Reads all credentials exclusively from process.env using the existing
 * repository secret names without ever logging or exposing values.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const VALID_TELEGRAM_ID = /^\d{4,20}$/;

/**
 * Splits a multi-ID env var using commas, semicolons, whitespace, or newlines,
 * deduplicates entries, and keeps only valid numeric Telegram user IDs.
 */
export function parseIdList(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return [];
  const tokens = rawValue
    .split(/[\s,;|]+/)
    .map((t) => t.trim())
    .filter((t) => VALID_TELEGRAM_ID.test(t));
  return [...new Set(tokens)];
}

export function normalizeTelegramId(rawValue) {
  if (rawValue === null || rawValue === undefined) return '';
  const cleaned = String(rawValue).trim();
  return VALID_TELEGRAM_ID.test(cleaned) ? cleaned : '';
}

export function loadConfig(env = process.env) {
  const botToken = typeof env.QALBE_SALIM_BOT_TOKEN === 'string'
    ? env.QALBE_SALIM_BOT_TOKEN.trim()
    : '';
  const primaryOwnerId = normalizeTelegramId(env.QALBE_SALIM_OWNER_ID);
  const secondaryOwnerId = normalizeTelegramId(env.QALBE_SALIM_OWNER_ID_2);
  const ownerSet = new Set([primaryOwnerId, secondaryOwnerId].filter(Boolean));
  // Owners always retain owner role even if also listed in supervisor IDs
  const supervisorIds = parseIdList(env.QALBE_SALIM_SUPERVISOR_IDS)
    .filter((id) => !ownerSet.has(id));

  const parsedPort = Number.parseInt(String(env.PORT || '3000'), 10);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536
    ? parsedPort
    : 3000;

  const parsedMaxAge = Number.parseInt(String(env.INIT_DATA_MAX_AGE_SEC || '86400'), 10);
  const initDataMaxAgeSec = Number.isInteger(parsedMaxAge) && parsedMaxAge >= 60 && parsedMaxAge <= 604800
    ? parsedMaxAge
    : 86400;

  const webAppUrl = typeof env.WEB_APP_URL === 'string' && env.WEB_APP_URL.startsWith('https://')
    ? env.WEB_APP_URL.trim()
    : 'https://nayagramplatform.github.io/QSWebPage/';

  const allowedOrigins = typeof env.ALLOWED_ORIGINS === 'string' && env.ALLOWED_ORIGINS.trim()
    ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : ['https://nayagramplatform.github.io', 'https://web.telegram.org'];

  return Object.freeze({
    botHandle: '@QalbeSalimOfficialBot',
    botToken,
    primaryOwnerId,
    secondaryOwnerId,
    supervisorIds: Object.freeze(supervisorIds),
    webhookSecret: typeof env.TELEGRAM_WEBHOOK_SECRET === 'string' ? env.TELEGRAM_WEBHOOK_SECRET.trim() : '',
    port,
    initDataMaxAgeSec,
    webAppUrl,
    allowedOrigins: Object.freeze(allowedOrigins),
    publicDir: path.join(REPO_ROOT, 'public'),
    dataDir: path.join(REPO_ROOT, 'public', 'data'),
    runtimeDir: path.join(REPO_ROOT, 'data'),
  });
}

/**
 * Scrubs any literal bot token or Telegram token-shaped strings from logs/messages.
 */
export function redactSecrets(input, botToken = '') {
  let text = String(input ?? '');
  if (botToken && botToken.length >= 10) {
    text = text.split(botToken).join('[REDACTED_BOT_TOKEN]');
  }
  return text.replace(/\b\d{6,15}:[A-Za-z0-9_-]{25,}\b/g, '[REDACTED_BOT_TOKEN]');
}

/**
 * Masks a numeric Telegram user ID for safe status summaries without exposing raw IDs.
 */
export function maskUserId(id) {
  const s = String(id ?? '');
  if (s.length <= 4) return '****';
  return `${'*'.repeat(Math.max(3, s.length - 4))}${s.slice(-4)}`;
}

/**
 * Server-side configuration loader for Railway & local production runtimes.
 * Reads all credentials exclusively from process.env using the existing
 * repository secret names without ever logging or exposing values.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const VALID_TELEGRAM_ID = /^\d{4,20}$/;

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

function normalizeHttpsUrl(rawValue, fallback = '') {
  if (typeof rawValue !== 'string') return fallback;
  const trimmed = rawValue.trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return fallback;
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return fallback;
  }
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

  const host = typeof env.HOST === 'string' && env.HOST.trim() ? env.HOST.trim() : '0.0.0.0';

  const parsedMaxAge = Number.parseInt(String(env.INIT_DATA_MAX_AGE_SEC || '86400'), 10);
  const initDataMaxAgeSec = Number.isInteger(parsedMaxAge) && parsedMaxAge >= 60 && parsedMaxAge <= 604800
    ? parsedMaxAge
    : 86400;

  const webAppUrl = normalizeHttpsUrl(
    env.WEB_APP_URL,
    'https://nayagramplatform.github.io/QSWebPage/',
  );

  // Railway automatically injects RAILWAY_PUBLIC_DOMAIN (hostname without protocol)
  const rawPublicBase = env.PUBLIC_BASE_URL
    || (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : '');
  const publicBaseUrl = normalizeHttpsUrl(rawPublicBase, '');

  const webhookSecret = typeof env.TELEGRAM_WEBHOOK_SECRET === 'string'
    ? env.TELEGRAM_WEBHOOK_SECRET.trim()
    : '';

  // Single-mode selector prevents duplicate webhook + polling execution.
  // Allowed: 'webhook' | 'polling' | 'off'
  const rawMode = String(env.BOT_MODE || '').trim().toLowerCase();
  let botMode = 'off';
  if (rawMode === 'webhook' || rawMode === 'polling' || rawMode === 'off') {
    botMode = rawMode;
  } else if (botToken && publicBaseUrl && webhookSecret) {
    botMode = 'webhook';
  }

  const defaultOrigins = [
    'https://nayagramplatform.github.io',
    'https://web.telegram.org',
    'https://telegram.org',
  ];
  if (publicBaseUrl) {
    try { defaultOrigins.push(new URL(publicBaseUrl).origin); } catch { /* noop */ }
  }
  const extraOrigins = typeof env.ALLOWED_ORIGINS === 'string' && env.ALLOWED_ORIGINS.trim()
    ? env.ALLOWED_ORIGINS.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter((o) => o && o !== '*')
    : [];
  const allowedOrigins = [...new Set([...defaultOrigins, ...extraOrigins])];

  const runtimeDir = typeof env.RUNTIME_DIR === 'string' && env.RUNTIME_DIR.trim()
    ? path.resolve(env.RUNTIME_DIR.trim())
    : path.join(REPO_ROOT, 'data');

  return Object.freeze({
    botHandle: '@QalbeSalimOfficialBot',
    channelId: typeof env.TELEGRAM_CHANNEL_ID === 'string' && env.TELEGRAM_CHANNEL_ID.trim() ? env.TELEGRAM_CHANNEL_ID.trim() : '@QalbeSalimOfficial',
    botToken,
    primaryOwnerId,
    secondaryOwnerId,
    supervisorIds: Object.freeze(supervisorIds),
    webhookSecret,
    botMode,
    publicBaseUrl,
    port,
    host,
    initDataMaxAgeSec,
    webAppUrl,
    allowedOrigins: Object.freeze(allowedOrigins),
    publicDir: path.join(REPO_ROOT, 'public'),
    dataDir: path.join(REPO_ROOT, 'public', 'data'),
    runtimeDir,
    autoSyncOnStart: String(env.AUTO_SYNC_BOT_ON_START || 'true').toLowerCase() !== 'false',
  });
}

export function redactSecrets(input, botToken = '') {
  let text = String(input ?? '');
  if (botToken && botToken.length >= 10) {
    text = text.split(botToken).join('[REDACTED_BOT_TOKEN]');
  }
  return text.replace(/\b\d{6,15}:[A-Za-z0-9_-]{25,}\b/g, '[REDACTED_BOT_TOKEN]');
}

export function maskUserId(id) {
  const s = String(id ?? '');
  if (s.length <= 4) return '****';
  return `${'*'.repeat(Math.max(3, s.length - 4))}${s.slice(-4)}`;
}

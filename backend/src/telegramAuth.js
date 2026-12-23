/**
 * Cryptographic verification of Telegram WebApp initData (HMAC-SHA256).
 * Follows Telegram's official WebAppData verification specification so the
 * backend NEVER trusts client-supplied user IDs or roles.
 */
import crypto from 'node:crypto';
import { normalizeTelegramId } from './config.js';

export function verifyTelegramInitData(initDataRaw, botToken, options = {}) {
  const maxAgeSec = options.maxAgeSec ?? 86400;
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);

  if (typeof botToken !== 'string' || !botToken.trim()) {
    return { ok: false, error: 'BOT_AUTH_NOT_CONFIGURED' };
  }
  if (typeof initDataRaw !== 'string' || !initDataRaw.trim() || initDataRaw.length > 8192) {
    return { ok: false, error: 'MISSING_INIT_DATA' };
  }

  let params;
  try {
    params = new URLSearchParams(initDataRaw);
  } catch {
    return { ok: false, error: 'MALFORMED_INIT_DATA' };
  }

  const receivedHash = params.get('hash') || '';
  if (!/^[a-f0-9]{64}$/i.test(receivedHash)) {
    return { ok: false, error: 'INVALID_SIGNATURE_FORMAT' };
  }

  const authDateRaw = params.get('auth_date') || '';
  const authDate = Number.parseInt(authDateRaw, 10);
  if (!Number.isInteger(authDate) || authDate <= 0) {
    return { ok: false, error: 'INVALID_AUTH_DATE' };
  }
  if (authDate > nowSec + 300) {
    return { ok: false, error: 'FUTURE_AUTH_DATE' };
  }
  if (nowSec - authDate > maxAgeSec) {
    return { ok: false, error: 'AUTH_DATA_EXPIRED' };
  }

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  const computedHashHex = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const expectedBuf = Buffer.from(computedHashHex, 'hex');
  const actualBuf = Buffer.from(receivedHash.toLowerCase(), 'hex');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { ok: false, error: 'INVALID_SIGNATURE' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'MISSING_USER_PAYLOAD' };
  }
  let userObj;
  try {
    userObj = JSON.parse(userRaw);
  } catch {
    return { ok: false, error: 'INVALID_USER_JSON' };
  }
  const userId = normalizeTelegramId(userObj?.id);
  if (!userId) {
    return { ok: false, error: 'INVALID_USER_ID' };
  }

  return {
    ok: true,
    authDate,
    user: {
      id: userId,
      firstName: typeof userObj.first_name === 'string' ? userObj.first_name.slice(0, 80) : '',
      lastName: typeof userObj.last_name === 'string' ? userObj.last_name.slice(0, 80) : '',
      username: typeof userObj.username === 'string' ? userObj.username.slice(0, 64) : '',
      languageCode: typeof userObj.language_code === 'string' ? userObj.language_code.slice(0, 12) : 'bn',
    },
  };
}

export function verifyWebhookSecret(providedSecret, configuredSecret) {
  if (!configuredSecret) return false; // Fail closed when webhook secret is unset
  if (typeof providedSecret !== 'string' || !providedSecret) return false;
  const a = Buffer.from(providedSecret, 'utf8');
  const b = Buffer.from(configuredSecret, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

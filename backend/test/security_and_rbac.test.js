import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { AuditLogger } from '../src/auditLog.js';
import { createBotDispatcher } from '../src/botHandlers.js';
import { loadConfig, parseIdList, redactSecrets } from '../src/config.js';
import { ContentStore } from '../src/contentStore.js';
import {
  PERMISSIONS,
  ROLES,
  canAttemptOwnerPromotion,
  hasPermission,
  resolveRole,
} from '../src/rbac.js';
import { createQalbeServer } from '../src/server.js';
import { verifyTelegramInitData, verifyWebhookSecret } from '../src/telegramAuth.js';

// Strictly synthetic test fixtures (never real tokens or IDs)
const FAKE_TOKEN = '123456789:TESTONLY_SYNTHETIC_TOKEN_VALUE_0000000000';
const FAKE_PRIMARY_OWNER = '100000001';
const FAKE_SECONDARY_OWNER = '100000002';
const FAKE_SUPERVISOR_1 = '200000001';
const FAKE_SUPERVISOR_2 = '200000002';
const FAKE_USER = '300000001';
const FAKE_WEBHOOK_SECRET = 'whsec_synthetic_test_secret_123456';

function signTelegramInitData(userObj, botToken, authDateSec = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDateSec));
  params.set('query_id', 'AAFakeQueryIdTest');
  params.set('user', JSON.stringify(userObj));
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

function makeTempConfig() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-test-'));
  const base = loadConfig({
    QALBE_SALIM_BOT_TOKEN: FAKE_TOKEN,
    QALBE_SALIM_OWNER_ID: FAKE_PRIMARY_OWNER,
    QALBE_SALIM_OWNER_ID_2: FAKE_SECONDARY_OWNER,
    QALBE_SALIM_SUPERVISOR_IDS: `${FAKE_SUPERVISOR_1}, ${FAKE_SUPERVISOR_2}\n${FAKE_PRIMARY_OWNER}`,
    TELEGRAM_WEBHOOK_SECRET: FAKE_WEBHOOK_SECRET,
  });
  return {
    tmpDir,
    config: Object.freeze({
      ...base,
      runtimeDir: tmpDir,
    }),
  };
}

function createFakeTelegramClient() {
  const sent = [];
  const callbacks = [];
  return {
    sent,
    callbacks,
    async sendMessage(chatId, text, extra = {}) {
      sent.push({ chatId, text, extra });
      return { ok: true };
    },
    async answerCallbackQuery(id, text = '', showAlert = false) {
      callbacks.push({ id, text, showAlert });
      return { ok: true };
    },
  };
}

test('parseIdList parses multi-delimiter lists and drops invalid entries', () => {
  const parsed = parseIdList('111111, 222222;333333\nnot_an_id 444444|222222|12');
  assert.deepEqual(parsed, ['111111', '222222', '333333', '444444']);
  assert.deepEqual(parseIdList(''), []);
});

test('redactSecrets scrubs exact bot tokens and token-shaped strings', () => {
  const leaked = `Error calling https://api.telegram.org/bot${FAKE_TOKEN}/getMe`;
  const scrubbed = redactSecrets(leaked, FAKE_TOKEN);
  assert.equal(scrubbed.includes(FAKE_TOKEN), false);
  assert.equal(scrubbed.includes('[REDACTED_BOT_TOKEN]'), true);

  const shaped = 'leak=987654321:ABCdefGHIjklMNOpqrSTUvwxYZ0123456';
  assert.equal(redactSecrets(shaped).includes('[REDACTED_BOT_TOKEN]'), true);
});

test('RBAC grants equal full authority to both Owners, limits Supervisors, denies Users', () => {
  const { config, tmpDir } = makeTempConfig();
  try {
    // Primary Owner listed in supervisors still retains PRIMARY_OWNER
    assert.equal(resolveRole(FAKE_PRIMARY_OWNER, config), ROLES.PRIMARY_OWNER);
    assert.equal(resolveRole(FAKE_SECONDARY_OWNER, config), ROLES.SECONDARY_OWNER);
    assert.equal(resolveRole(FAKE_SUPERVISOR_1, config), ROLES.SUPERVISOR);
    assert.equal(resolveRole(FAKE_SUPERVISOR_2, config), ROLES.SUPERVISOR);
    assert.equal(resolveRole(FAKE_USER, config), ROLES.USER);
    assert.equal(config.supervisorIds.includes(FAKE_PRIMARY_OWNER), false);

    // Owners have equal permissions
    for (const perm of Object.values(PERMISSIONS)) {
      assert.equal(hasPermission(ROLES.PRIMARY_OWNER, perm), true, `Primary owner missing ${perm}`);
      assert.equal(hasPermission(ROLES.SECONDARY_OWNER, perm), true, `Secondary owner missing ${perm}`);
    }

    // Supervisor has strictly limited permissions
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.VIEW_ADMIN_PANEL), true);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.VIEW_STATS), true);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.MANAGE_FLAGS), true);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.VIEW_SUPERVISOR_AUDIT), true);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.VIEW_FULL_AUDIT), false);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.TOGGLE_MAINTENANCE), false);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.MANAGE_OWNERS), false);
    assert.equal(hasPermission(ROLES.SUPERVISOR, PERMISSIONS.SEND_BROADCAST), false);

    // Anti-escalation: no one can promote to owner via bot/API
    assert.equal(canAttemptOwnerPromotion(ROLES.SUPERVISOR, ROLES.PRIMARY_OWNER).allowed, false);
    assert.equal(canAttemptOwnerPromotion(ROLES.USER, ROLES.SECONDARY_OWNER).allowed, false);
    assert.equal(canAttemptOwnerPromotion(ROLES.PRIMARY_OWNER, ROLES.PRIMARY_OWNER).allowed, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('verifyTelegramInitData validates HMAC-SHA256 and rejects tampered/expired/wrong-token payloads', () => {
  const user = { id: Number(FAKE_PRIMARY_OWNER), first_name: 'Owner', username: 'owner_test' };
  const valid = signTelegramInitData(user, FAKE_TOKEN);
  const res = verifyTelegramInitData(valid, FAKE_TOKEN);
  assert.equal(res.ok, true);
  assert.equal(res.user.id, FAKE_PRIMARY_OWNER);

  // Tampered payload
  const tampered = valid.replace('Owner', 'Hacker');
  assert.equal(verifyTelegramInitData(tampered, FAKE_TOKEN).ok, false);

  // Wrong token
  assert.equal(verifyTelegramInitData(valid, '999999999:OTHER_WRONG_TOKEN_VALUE_1234567890').ok, false);

  // Expired auth_date (older than 24h)
  const old = signTelegramInitData(user, FAKE_TOKEN, Math.floor(Date.now() / 1000) - 90000);
  assert.equal(verifyTelegramInitData(old, FAKE_TOKEN).ok, false);

  // Future auth_date
  const future = signTelegramInitData(user, FAKE_TOKEN, Math.floor(Date.now() / 1000) + 3600);
  assert.equal(verifyTelegramInitData(future, FAKE_TOKEN).ok, false);

  // Missing hash
  assert.equal(verifyTelegramInitData('user=%7B%22id%22%3A12345%7D', FAKE_TOKEN).ok, false);

  // Webhook secret fails closed when unset or mismatched
  assert.equal(verifyWebhookSecret('', ''), false);
  assert.equal(verifyWebhookSecret('wrong', FAKE_WEBHOOK_SECRET), false);
  assert.equal(verifyWebhookSecret(FAKE_WEBHOOK_SECRET, FAKE_WEBHOOK_SECRET), true);
});

test('Bot dispatcher enforces RBAC on commands/callbacks and logs ALLOWED & DENIED actions', async () => {
  const { config, tmpDir } = makeTempConfig();
  try {
    const store = new ContentStore(config.dataDir);
    const audit = new AuditLogger(config.runtimeDir, config.botToken);
    const client = createFakeTelegramClient();
    const state = { startedAt: new Date().toISOString(), maintenanceMode: false, flags: [] };
    const dispatcher = createBotDispatcher({ config, store, audit, state, client });

    // Public user commands work
    for (const cmd of ['/start', '/quran', '/hadith', '/policies']) {
      const r = await dispatcher.handleUpdate({ message: { chat: { id: 1 }, from: { id: Number(FAKE_USER) }, text: cmd } });
      assert.equal(r.handled, true);
    }

    // Normal user denied /admin
    const deniedUser = await dispatcher.handleUpdate({ message: { chat: { id: 1 }, from: { id: Number(FAKE_USER) }, text: '/admin' } });
    assert.equal(deniedUser.denied, true);

    // Supervisor allowed /admin, denied toggle_maintenance & /promote_owner
    const supAdmin = await dispatcher.handleUpdate({ message: { chat: { id: 2 }, from: { id: Number(FAKE_SUPERVISOR_1) }, text: '/admin' } });
    assert.equal(supAdmin.denied, undefined);
    const supMaint = await dispatcher.handleUpdate({
      callback_query: { id: 'cb1', from: { id: Number(FAKE_SUPERVISOR_1) }, message: { chat: { id: 2 } }, data: 'admin:toggle_maintenance' },
    });
    assert.equal(supMaint.denied, true);
    assert.equal(state.maintenanceMode, false);

    const supPromote = await dispatcher.handleUpdate({ message: { chat: { id: 2 }, from: { id: Number(FAKE_SUPERVISOR_1) }, text: '/promote_owner' } });
    assert.equal(supPromote.denied, true);

    // Secondary Owner has equal authority to toggle maintenance
    const own2Maint = await dispatcher.handleUpdate({
      callback_query: { id: 'cb2', from: { id: Number(FAKE_SECONDARY_OWNER) }, message: { chat: { id: 3 } }, data: 'admin:toggle_maintenance' },
    });
    assert.equal(own2Maint.denied, undefined);
    assert.equal(state.maintenanceMode, true);

    const ownerAudit = audit.recentForRole(ROLES.PRIMARY_OWNER, 20);
    assert.equal(ownerAudit.some((e) => e.outcome === 'DENIED' && e.action === 'toggle_maintenance'), true);
    assert.equal(ownerAudit.some((e) => e.outcome === 'ALLOWED' && e.action === 'toggle_maintenance'), true);
    assert.equal(ownerAudit.some((e) => e.outcome === 'DENIED' && e.action === 'promote_owner_attempt'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP server protects Admin API, serves real corpus, and blocks path traversal', async () => {
  const { config, tmpDir } = makeTempConfig();
  const { server } = createQalbeServer({ config, client: createFakeTelegramClient() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Public endpoints
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.botConfigured, true);

    const manifest = await (await fetch(`${baseUrl}/api/public/manifest`)).json();
    assert.equal(manifest.counts.surahs, 18);
    assert.equal(manifest.counts.hadiths, 61);
    assert.equal(manifest.counts.asmaulHusna, 99);

    const search = await (await fetch(`${baseUrl}/api/public/search?q=${encodeURIComponent('আল্লাহ')}`)).json();
    assert.ok(Array.isArray(search.results) && search.results.length > 0);

    const surahs = await fetch(`${baseUrl}/api/public/content/surahs`);
    assert.equal(surahs.status, 200);

    // Path traversal blocked
    const traversal = await fetch(`${baseUrl}/%2e%2e/package.json`);
    assert.ok(traversal.status === 403 || traversal.status === 404);

    // Webhook rejects missing/invalid secret
    const badWh = await fetch(`${baseUrl}/api/telegram/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(badWh.status, 403);

    // Unauthenticated Admin API -> 401
    const noAuth = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(noAuth.status, 401);

    const userInit = signTelegramInitData({ id: Number(FAKE_USER), first_name: 'Reader' }, FAKE_TOKEN);
    const supInit = signTelegramInitData({ id: Number(FAKE_SUPERVISOR_1), first_name: 'Sup' }, FAKE_TOKEN);
    const own1Init = signTelegramInitData({ id: Number(FAKE_PRIMARY_OWNER), first_name: 'Owner1' }, FAKE_TOKEN);
    const own2Init = signTelegramInitData({ id: Number(FAKE_SECONDARY_OWNER), first_name: 'Owner2' }, FAKE_TOKEN);

    // Normal user denied admin overview -> 403
    assert.equal((await fetch(`${baseUrl}/api/admin/overview`, { headers: { 'X-Telegram-Init-Data': userInit } })).status, 403);

    // Supervisor allowed overview + flags, denied maintenance + promote
    assert.equal((await fetch(`${baseUrl}/api/admin/overview`, { headers: { 'X-Telegram-Init-Data': supInit } })).status, 200);
    const flagRes = await fetch(`${baseUrl}/api/admin/flags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': supInit },
      body: JSON.stringify({ section: 'hadiths', itemId: '1', note: 'Review punctuation' }),
    });
    assert.equal(flagRes.status, 201);
    assert.equal((await fetch(`${baseUrl}/api/admin/maintenance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': supInit },
      body: JSON.stringify({ enabled: true }),
    })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/admin/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': supInit },
      body: JSON.stringify({ targetRole: 'PRIMARY_OWNER' }),
    })).status, 403);

    // Both Primary and Secondary Owners can toggle maintenance and view full audit log
    const m1 = await fetch(`${baseUrl}/api/admin/maintenance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': own1Init },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(m1.status, 200);
    assert.equal((await m1.json()).maintenanceMode, true);

    const m2 = await fetch(`${baseUrl}/api/admin/maintenance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': own2Init },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(m2.status, 200);
    assert.equal((await m2.json()).maintenanceMode, false);

    const aud = await (await fetch(`${baseUrl}/api/admin/audit?limit=30`, { headers: { 'X-Telegram-Init-Data': own1Init } })).json();
    assert.equal(aud.scope, 'full');
    assert.ok(aud.entries.length >= 4);

    // Frontend never leaks bot token
    const html = await (await fetch(`${baseUrl}/`)).text();
    const js = await (await fetch(`${baseUrl}/app.js`)).text();
    assert.equal(html.includes(FAKE_TOKEN), false);
    assert.equal(js.includes(FAKE_TOKEN), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Railway config enforces single BOT_MODE, strict CORS allowlist & exposes all new Play Store datasets', async () => {
  const autoHookCfg = loadConfig({
    QALBE_SALIM_BOT_TOKEN: FAKE_TOKEN,
    RAILWAY_PUBLIC_DOMAIN: 'qalbe-salim-prod.up.railway.app',
    TELEGRAM_WEBHOOK_SECRET: FAKE_WEBHOOK_SECRET,
    ALLOWED_ORIGINS: 'https://custom-miniapp.example,*',
  });
  assert.equal(autoHookCfg.botMode, 'webhook');
  assert.equal(autoHookCfg.publicBaseUrl, 'https://qalbe-salim-prod.up.railway.app');
  assert.equal(autoHookCfg.allowedOrigins.includes('*'), false);
  assert.equal(autoHookCfg.allowedOrigins.includes('https://nayagramplatform.github.io'), true);
  assert.equal(autoHookCfg.allowedOrigins.includes('https://custom-miniapp.example'), true);

  const pollCfg = loadConfig({
    QALBE_SALIM_BOT_TOKEN: FAKE_TOKEN,
    BOT_MODE: 'polling',
  });
  assert.equal(pollCfg.botMode, 'polling');

  const { config, tmpDir } = makeTempConfig();
  const { server } = createQalbeServer({ config, client: createFakeTelegramClient() });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // Allowed CORS origin echoed explicitly
    const okCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://nayagramplatform.github.io' },
    });
    assert.equal(okCors.headers.get('access-control-allow-origin'), 'https://nayagramplatform.github.io');
    const hj = await okCors.json();
    assert.equal(typeof hj.uptimeSec, 'number');
    assert.equal(hj.webhookSecretConfigured, true);

    // Untrusted CORS origin NOT allowed
    const badCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(badCors.headers.get('access-control-allow-origin'), null);

    // All new Play Store datasets served cleanly
    for (const col of ['noorani_qaida', 'daily_sunnah', 'azan_library', 'baby_names', 'family_sunnah', 'madhhab_guide', 'shirk_bidah', 'akhirat_khutbah']) {
      const r = await fetch(`${baseUrl}/api/public/content/${col}`);
      assert.equal(r.status, 200, `Missing collection ${col}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Rich table formatter escapes HTML safely; Supervisors submit drafts only while Owners publish directly', async () => {
  const { buildRichPostHtml } = await import('../src/postFormatter.js');
  const html = buildRichPostHtml({
    title: 'Test <script> & Title',
    headers: ['Col1', 'Col2'],
    rows: [['<img src=x>', 'OK']],
    quote: 'Quote & "safe"',
  });
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
  assert.equal(html.includes('<pre>'), true);
  assert.equal(html.includes('<blockquote expandable>'), true);

  const { config, tmpDir } = makeTempConfig();
  const fakeClient = createFakeTelegramClient();
  const { server } = createQalbeServer({ config, client: fakeClient });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    // Public tables endpoint
    const tr = await fetch(`${baseUrl}/api/public/tables`);
    assert.equal(tr.status, 200);
    const tj = await tr.json();
    assert.ok(tj.tables.length >= 4 && tj.reminders.length >= 4);

    const supInit = signTelegramInitData({ id: Number(FAKE_SUPERVISOR_1), first_name: 'Sup' }, FAKE_TOKEN);
    const own2Init = signTelegramInitData({ id: Number(FAKE_SECONDARY_OWNER), first_name: 'Owner2' }, FAKE_TOKEN);

    // Supervisor can submit draft -> 201
    const dRes = await fetch(`${baseUrl}/api/admin/drafts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': supInit },
      body: JSON.stringify({ title: 'Draft Post', body: 'Hello', headers: ['A', 'B'], rows: [['1', '2']] }),
    });
    assert.equal(dRes.status, 201);
    const draft = (await dRes.json()).draft;

    // Supervisor CANNOT publish directly -> 403 OWNER_ONLY
    const badPub = await fetch(`${baseUrl}/api/admin/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': supInit },
      body: JSON.stringify({ title: 'Attempt', body: 'Unauthorized' }),
    });
    assert.equal(badPub.status, 403);

    // Secondary Owner CAN publish draft directly -> 200
    const okPub = await fetch(`${baseUrl}/api/admin/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': own2Init },
      body: JSON.stringify({ title: draft.title, body: draft.body, headers: draft.headers, rows: draft.rows, draftId: draft.id }),
    });
    assert.equal(okPub.status, 200);
    assert.ok(fakeClient.sent.some((m) => m.extra?.parse_mode === 'HTML' && m.text.includes('<pre>')));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

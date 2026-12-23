/**
 * Qalbe Salim Official Telegram Bot & Mini App HTTP Server (Railway-ready).
 * - Serves static Mini App frontend from public/ with strict path confinement & security headers
 * - Verifies Telegram WebApp initData HMAC-SHA256 on EVERY privileged endpoint
 * - Enforces Primary Owner, Secondary Owner & Supervisor RBAC strictly server-side
 * - Supports BOT_MODE=webhook | polling | off (never runs webhook + polling simultaneously)
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AuditLogger } from './auditLog.js';
import { createBotDispatcher } from './botHandlers.js';
import { loadConfig, redactSecrets } from './config.js';
import { ALLOWED_COLLECTIONS, ContentStore } from './contentStore.js';
import {
  PERMISSIONS,
  canAttemptOwnerPromotion,
  hasPermission,
  isOwnerRole,
  listPermissions,
  resolveRole,
  roleDisplayName,
} from './rbac.js';
import { verifyTelegramInitData, verifyWebhookSecret } from './telegramAuth.js';
import { PUBLIC_BOT_COMMANDS, TelegramClient } from './telegramClient.js';
import { DAILY_REMINDERS, ISLAMIC_TABLES, buildRichPostHtml } from './postFormatter.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function setSecurityHeaders(res, isApi = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=()');
  if (!isApi) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' https:; connect-src 'self' https:; frame-ancestors https://web.telegram.org https://*.telegram.org 'self'; base-uri 'self'; object-src 'none'",
    );
  }
}

function sendJson(res, status, obj, origin = '', allowedOrigins = []) {
  setSecurityHeaders(res, true);
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Telegram-Init-Data');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function loadExistingFlags(flagsPath) {
  if (!fs.existsSync(flagsPath)) return [];
  try {
    return fs.readFileSync(flagsPath, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(-200)
      .map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function createQalbeServer(options = {}) {
  const config = options.config ?? loadConfig();
  const store = options.store ?? new ContentStore(config.dataDir);
  const audit = options.audit ?? new AuditLogger(config.runtimeDir, config.botToken);
  const client = options.client ?? new TelegramClient(config.botToken);
  const flagsPath = path.resolve(config.runtimeDir, 'correction_flags.jsonl');
  const draftsPath = path.resolve(config.runtimeDir, 'post_drafts.json');
  const loadDrafts = () => { try { return fs.existsSync(draftsPath) ? JSON.parse(fs.readFileSync(draftsPath, 'utf8')) : []; } catch { return []; } };
  const saveDrafts = (arr) => { try { fs.mkdirSync(path.resolve(config.runtimeDir), { recursive: true }); fs.writeFileSync(draftsPath, JSON.stringify(arr.slice(-100)), { encoding: 'utf8', mode: 0o600 }); } catch {} };
  const state = options.state ?? {
    startedAt: new Date().toISOString(),
    maintenanceMode: false,
    flags: loadExistingFlags(flagsPath),
    drafts: loadDrafts(),
    webhookRegistered: false,
    lastBotSyncAt: null,
  };
  const botDispatcher = createBotDispatcher({ config, store, audit, state, client });

  function authenticateRequest(req, bodyObj = null) {
    const rawInitData =
      req.headers['x-telegram-init-data'] ||
      (bodyObj && typeof bodyObj.initData === 'string' ? bodyObj.initData : '');
    const auth = verifyTelegramInitData(String(rawInitData || ''), config.botToken, {
      maxAgeSec: config.initDataMaxAgeSec,
    });
    if (!auth.ok) {
      return { ok: false, status: auth.error === 'BOT_AUTH_NOT_CONFIGURED' ? 503 : 401, error: auth.error };
    }
    const role = resolveRole(auth.user.id, config);
    return { ok: true, user: auth.user, role, permissions: listPermissions(role) };
  }

  const server = http.createServer(async (req, res) => {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {}, reqOrigin, config.allowedOrigins);
      return;
    }

    try {
      // ===== PUBLIC HEALTH & CORPUS ROUTES =====
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'qalbe-salim-telegram-backend',
          botHandle: config.botHandle,
          botMode: config.botMode,
          botConfigured: Boolean(config.botToken),
          webhookSecretConfigured: Boolean(config.webhookSecret),
          webhookRegistered: Boolean(state.webhookRegistered),
          maintenanceMode: state.maintenanceMode,
          uptimeSec: Math.round(process.uptime()),
          lastBotSyncAt: state.lastBotSyncAt,
          rolesConfigured: {
            primaryOwner: Boolean(config.primaryOwnerId),
            secondaryOwner: Boolean(config.secondaryOwnerId),
            supervisorCount: config.supervisorIds.length,
          },
        }, reqOrigin, config.allowedOrigins);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/public/manifest') {
        sendJson(res, 200, store.getManifest(), reqOrigin, config.allowedOrigins);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/public/tables') {
        sendJson(res, 200, { ok: true, tables: ISLAMIC_TABLES, reminders: DAILY_REMINDERS }, reqOrigin, config.allowedOrigins);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/public/daily') {
        sendJson(res, 200, store.getDailySelection(), reqOrigin, config.allowedOrigins);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/public/search') {
        const q = url.searchParams.get('q') || '';
        const limit = url.searchParams.get('limit') || '25';
        sendJson(res, 200, { query: q, results: store.search(q, limit) }, reqOrigin, config.allowedOrigins);
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/api/public/content/')) {
        const name = pathname.slice('/api/public/content/'.length);
        if (!ALLOWED_COLLECTIONS.includes(name)) {
          sendJson(res, 404, { ok: false, error: 'UNKNOWN_COLLECTION' }, reqOrigin, config.allowedOrigins);
          return;
        }
        const data = store.getCollection(name);
        if (data === null) {
          sendJson(res, 404, { ok: false, error: 'COLLECTION_NOT_FOUND' }, reqOrigin, config.allowedOrigins);
          return;
        }
        sendJson(res, 200, data, reqOrigin, config.allowedOrigins);
        return;
      }

      // ===== TELEGRAM WEBHOOK (FAIL-CLOSED SECRET TOKEN CHECK) =====
      if (req.method === 'POST' && pathname === '/api/telegram/webhook') {
        const providedSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
        if (!verifyWebhookSecret(providedSecret, config.webhookSecret)) {
          audit.record({ actorId: '0000', actorRole: 'USER', action: 'webhook_auth', source: 'bot_webhook', outcome: 'DENIED' });
          sendJson(res, 403, { ok: false, error: 'INVALID_WEBHOOK_SECRET' });
          return;
        }
        const update = await readJsonBody(req, 131072);
        const result = await botDispatcher.handleUpdate(update);
        sendJson(res, 200, { ok: true, result });
        return;
      }

      // ===== AUTH SESSION (CRYPTOGRAPHIC TELEGRAM INITDATA CHECK) =====
      if (req.method === 'POST' && pathname === '/api/auth/session') {
        const body = await readJsonBody(req, 16384);
        const auth = authenticateRequest(req, body);
        if (!auth.ok) {
          sendJson(res, auth.status, { ok: false, error: auth.error }, reqOrigin, config.allowedOrigins);
          return;
        }
        sendJson(res, 200, {
          ok: true,
          user: {
            firstName: auth.user.firstName,
            username: auth.user.username,
            languageCode: auth.user.languageCode,
          },
          role: auth.role,
          roleLabel: roleDisplayName(auth.role),
          permissions: auth.permissions,
        }, reqOrigin, config.allowedOrigins);
        return;
      }

      // ===== PROTECTED ADMIN ROUTES (STRICT BACKEND RBAC) =====
      if (pathname.startsWith('/api/admin/')) {
        const body = req.method === 'POST' ? await readJsonBody(req, 16384) : null;
        const auth = authenticateRequest(req, body);
        if (!auth.ok) {
          sendJson(res, auth.status, { ok: false, error: auth.error }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'GET' && pathname === '/api/admin/overview') {
          if (!hasPermission(auth.role, PERMISSIONS.VIEW_ADMIN_PANEL)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'admin_panel', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'FORBIDDEN' }, reqOrigin, config.allowedOrigins);
            return;
          }
          audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'admin_panel', source: 'mini_app_api', outcome: 'ALLOWED' });
          sendJson(res, 200, {
            ok: true,
            role: auth.role,
            roleLabel: roleDisplayName(auth.role),
            permissions: auth.permissions,
            startedAt: state.startedAt,
            maintenanceMode: state.maintenanceMode,
            counts: store.getManifest().counts,
            flagsCount: state.flags.length,
            draftsCount: (state.drafts || []).filter((d) => d.status === 'pending').length,
            channelTarget: config.channelId,
            recentFlags: state.flags.slice(-20).reverse(),
            ...(isOwnerRole(auth.role)
              ? {
                  governance: {
                    primaryOwnerConfigured: Boolean(config.primaryOwnerId),
                    secondaryOwnerConfigured: Boolean(config.secondaryOwnerId),
                    supervisorCount: config.supervisorIds.length,
                    botMode: config.botMode,
                    webhookRegistered: Boolean(state.webhookRegistered),
                  },
                }
              : {}),
          }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'GET' && pathname === '/api/admin/audit') {
          const perm = isOwnerRole(auth.role) ? PERMISSIONS.VIEW_FULL_AUDIT : PERMISSIONS.VIEW_SUPERVISOR_AUDIT;
          if (!hasPermission(auth.role, perm)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'view_audit', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'FORBIDDEN' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const limit = url.searchParams.get('limit') || '30';
          sendJson(res, 200, {
            ok: true,
            scope: isOwnerRole(auth.role) ? 'full' : 'supervisor_limited',
            entries: audit.recentForRole(auth.role, limit),
          }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/admin/maintenance') {
          if (!hasPermission(auth.role, PERMISSIONS.TOGGLE_MAINTENANCE)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'toggle_maintenance', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'OWNER_ONLY' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const nextMode = typeof body?.enabled === 'boolean' ? body.enabled : !state.maintenanceMode;
          state.maintenanceMode = nextMode;
          audit.record({
            actorId: auth.user.id,
            actorRole: auth.role,
            action: 'toggle_maintenance',
            source: 'mini_app_api',
            outcome: 'ALLOWED',
            details: `maintenanceMode=${nextMode}`,
          });
          sendJson(res, 200, { ok: true, maintenanceMode: state.maintenanceMode }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/admin/flags') {
          if (!hasPermission(auth.role, PERMISSIONS.MANAGE_FLAGS)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'flag_correction', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'FORBIDDEN' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const section = String(body?.section || '').trim().slice(0, 60);
          const itemId = String(body?.itemId || '').trim().slice(0, 80);
          const note = String(body?.note || '').trim().slice(0, 360);
          if (!section || !note) {
            sendJson(res, 400, { ok: false, error: 'SECTION_AND_NOTE_REQUIRED' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const flag = {
            id: `flg_${Date.now()}`,
            createdAt: new Date().toISOString(),
            submittedRole: auth.role,
            section: redactSecrets(section, config.botToken),
            itemId: redactSecrets(itemId, config.botToken),
            note: redactSecrets(note, config.botToken),
          };
          state.flags.push(flag);
          if (flagsPath.startsWith(path.resolve(config.runtimeDir) + path.sep)) {
            try {
              fs.mkdirSync(path.resolve(config.runtimeDir), { recursive: true });
              fs.appendFileSync(flagsPath, `${JSON.stringify(flag)}\n`, { encoding: 'utf8', mode: 0o600 });
            } catch {
              // ignore read-only fs
            }
          }
          audit.record({
            actorId: auth.user.id,
            actorRole: auth.role,
            action: 'flag_correction',
            source: 'mini_app_api',
            outcome: 'ALLOWED',
            target: `${section}:${itemId}`,
          });
          sendJson(res, 201, { ok: true, flag }, reqOrigin, config.allowedOrigins);
          return;
        }


        if (req.method === 'GET' && pathname === '/api/admin/drafts') {
          if (!hasPermission(auth.role, PERMISSIONS.VIEW_ADMIN_PANEL)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'view_drafts', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'FORBIDDEN' }, reqOrigin, config.allowedOrigins);
            return;
          }
          sendJson(res, 200, { ok: true, drafts: [...(state.drafts || [])].reverse().slice(0, 50) }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/admin/drafts') {
          if (!hasPermission(auth.role, PERMISSIONS.SUBMIT_DRAFT)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'submit_draft', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'FORBIDDEN' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const title = redactSecrets(String(body?.title || '').trim().slice(0, 140), config.botToken);
          const textBody = redactSecrets(String(body?.body || '').trim().slice(0, 2600), config.botToken);
          const quote = redactSecrets(String(body?.quote || '').trim().slice(0, 700), config.botToken);
          const headers = Array.isArray(body?.headers) ? body.headers.slice(0, 4).map((h) => String(h || '').trim().slice(0, 30)) : [];
          const rows = Array.isArray(body?.rows) ? body.rows.slice(0, 15).map((r) => Array.isArray(r) ? r.slice(0, 4).map((c) => String(c || '').trim().slice(0, 36)) : []) : [];
          if (!title && !textBody && !rows.length) {
            sendJson(res, 400, { ok: false, error: 'CONTENT_REQUIRED' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const draft = {
            id: `drf_${Date.now()}`,
            createdAt: new Date().toISOString(),
            authorRole: auth.role,
            title,
            body: textBody,
            quote,
            headers,
            rows,
            status: 'pending',
          };
          state.drafts = Array.isArray(state.drafts) ? state.drafts : [];
          state.drafts.push(draft);
          saveDrafts(state.drafts);
          audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'submit_draft', source: 'mini_app_api', outcome: 'ALLOWED', target: draft.id });
          sendJson(res, 201, { ok: true, draft }, reqOrigin, config.allowedOrigins);
          return;
        }

        if (req.method === 'POST' && pathname === '/api/admin/publish') {
          if (!hasPermission(auth.role, PERMISSIONS.PUBLISH_CHANNEL)) {
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'publish_channel', source: 'mini_app_api', outcome: 'DENIED' });
            sendJson(res, 403, { ok: false, error: 'OWNER_ONLY' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const title = redactSecrets(String(body?.title || '').trim().slice(0, 140), config.botToken);
          const subtitle = redactSecrets(String(body?.subtitle || '').trim().slice(0, 140), config.botToken);
          const textBody = redactSecrets(String(body?.body || '').trim().slice(0, 2600), config.botToken);
          const quote = redactSecrets(String(body?.quote || '').trim().slice(0, 700), config.botToken);
          const headers = Array.isArray(body?.headers) ? body.headers.slice(0, 4).map((h) => String(h || '').trim().slice(0, 30)) : [];
          const rows = Array.isArray(body?.rows) ? body.rows.slice(0, 15).map((r) => Array.isArray(r) ? r.slice(0, 4).map((c) => String(c || '').trim().slice(0, 36)) : []) : [];
          const footer = 'ক্বালবে সালীম · @QalbeSalimOfficialBot';
          if (!title && !textBody && !rows.length) {
            sendJson(res, 400, { ok: false, error: 'CONTENT_REQUIRED' }, reqOrigin, config.allowedOrigins);
            return;
          }
          const html = buildRichPostHtml({ title, subtitle, headers, rows, body: textBody, quote, footer });
          const previewOnly = Boolean(body?.previewOnly);
          const targetChat = previewOnly ? auth.user.id : config.channelId;
          try {
            await client.sendMessage(targetChat, html, {
              parse_mode: 'HTML',
              reply_markup: { inline_keyboard: [[{ text: '🕌 Qalbe Salim খুলুন', web_app: { url: config.webAppUrl }, style: 'success' }]] },
            });
            if (body?.draftId && !previewOnly) {
              const target = (state.drafts || []).find((d) => d.id === body.draftId);
              if (target) {
                target.status = 'published';
                target.publishedAt = new Date().toISOString();
                saveDrafts(state.drafts);
              }
            }
            audit.record({
              actorId: auth.user.id,
              actorRole: auth.role,
              action: previewOnly ? 'preview_post' : 'publish_channel',
              source: 'mini_app_api',
              outcome: 'ALLOWED',
              target: String(targetChat),
            });
            sendJson(res, 200, { ok: true, previewOnly, target: previewOnly ? 'owner_preview' : config.channelId }, reqOrigin, config.allowedOrigins);
          } catch (err) {
            const msg = redactSecrets(err?.message || 'PUBLISH_FAILED', config.botToken);
            audit.record({ actorId: auth.user.id, actorRole: auth.role, action: 'publish_channel', source: 'mini_app_api', outcome: 'DENIED', details: msg });
            sendJson(res, 502, { ok: false, error: 'TELEGRAM_PUBLISH_FAILED', details: msg }, reqOrigin, config.allowedOrigins);
          }
          return;
        }

        if (req.method === 'POST' && pathname === '/api/admin/promote') {
          const targetRole = String(body?.targetRole || 'PRIMARY_OWNER');
          const check = canAttemptOwnerPromotion(auth.role, targetRole);
          audit.record({
            actorId: auth.user.id,
            actorRole: auth.role,
            action: 'promote_owner_attempt',
            source: 'mini_app_api',
            outcome: 'DENIED',
            target: targetRole,
            details: check.reason,
          });
          sendJson(res, 403, { ok: false, error: check.reason }, reqOrigin, config.allowedOrigins);
          return;
        }

        sendJson(res, 404, { ok: false, error: 'NOT_FOUND' }, reqOrigin, config.allowedOrigins);
        return;
      }

      // ===== STATIC TELEGRAM MINI APP (PATH-CONFINED) =====
      if (req.method === 'GET' || req.method === 'HEAD') {
        const publicRoot = path.resolve(config.publicDir);
        let decodedPath;
        try {
          decodedPath = decodeURIComponent(pathname);
        } catch {
          sendJson(res, 400, { ok: false, error: 'BAD_PATH' });
          return;
        }
        const safeRel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
        const resolved = path.resolve(publicRoot, safeRel);
        if (!resolved.startsWith(publicRoot + path.sep) && resolved !== path.join(publicRoot, 'index.html')) {
          sendJson(res, 403, { ok: false, error: 'FORBIDDEN_PATH' });
          return;
        }
        if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          const ext = path.extname(resolved).toLowerCase();
          setSecurityHeaders(res, false);
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': ext === '.json' ? 'public, max-age=300' : 'public, max-age=600',
          });
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          fs.createReadStream(resolved).pipe(res);
          return;
        }
        if (!path.extname(safeRel)) {
          const indexPath = path.join(publicRoot, 'index.html');
          if (fs.existsSync(indexPath)) {
            setSecurityHeaders(res, false);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(indexPath).pipe(res);
            return;
          }
        }
        sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
        return;
      }

      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
    } catch (err) {
      const msg = redactSecrets(err?.message || 'INTERNAL_ERROR', config.botToken);
      if (msg === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { ok: false, error: 'PAYLOAD_TOO_LARGE' });
      } else if (msg === 'INVALID_JSON') {
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
      } else {
        process.stderr.write(`[HTTP_ERROR] ${new Date().toISOString()} ${req.method} ${pathname}: ${msg}\n`);
        sendJson(res, 500, { ok: false, error: 'INTERNAL_SERVER_ERROR' });
      }
    }
  });

  return { server, config, store, audit, state, botDispatcher, client };
}

async function bootstrapBotMode({ config, client, botDispatcher, state }) {
  if (!config.botToken) {
    process.stdout.write('[BOT] Token not configured; running HTTP API / static mode only.\n');
    return () => {};
  }
  if (config.botMode === 'off') {
    process.stdout.write('[BOT] BOT_MODE=off; skipping webhook/polling startup.\n');
    return () => {};
  }

  if (config.autoSyncOnStart) {
    try {
      await client.setMyCommands([...PUBLIC_BOT_COMMANDS]);
      if (config.webAppUrl) await client.setChatMenuButton(config.webAppUrl);
      state.lastBotSyncAt = new Date().toISOString();
      process.stdout.write(`[BOT] Synced ${PUBLIC_BOT_COMMANDS.length} commands & menu button.\n`);
    } catch (err) {
      process.stderr.write(`[BOT_SYNC_WARN] ${redactSecrets(err?.message || err, config.botToken)}\n`);
    }
  }

  if (config.botMode === 'webhook') {
    if (!config.publicBaseUrl || !config.webhookSecret) {
      process.stderr.write('[BOT_WEBHOOK_WARN] BOT_MODE=webhook requires PUBLIC_BASE_URL (or RAILWAY_PUBLIC_DOMAIN) and TELEGRAM_WEBHOOK_SECRET.\n');
      return () => {};
    }
    const webhookUrl = `${config.publicBaseUrl}/api/telegram/webhook`;
    try {
      await client.setWebhook(webhookUrl, config.webhookSecret);
      state.webhookRegistered = true;
      process.stdout.write(`[BOT] Webhook registered -> ${webhookUrl}\n`);
    } catch (err) {
      process.stderr.write(`[BOT_WEBHOOK_ERROR] ${redactSecrets(err?.message || err, config.botToken)}\n`);
    }
    return () => {};
  }

  // BOT_MODE === 'polling': clear any stale webhook first so Telegram never sends duplicate/conflicting updates
  let polling = true;
  (async () => {
    try {
      await client.deleteWebhook(false);
      process.stdout.write('[BOT] Polling mode active (stale webhook cleared).\n');
    } catch (err) {
      process.stderr.write(`[BOT_POLL_WARN] Could not clear webhook: ${redactSecrets(err?.message || err, config.botToken)}\n`);
    }
    let offset = 0;
    while (polling) {
      try {
        const updates = await client.getUpdates(offset, 25);
        for (const u of updates) {
          offset = Math.max(offset, (u.update_id || 0) + 1);
          await botDispatcher.handleUpdate(u);
        }
      } catch (err) {
        if (!polling) break;
        process.stderr.write(`[BOT_POLL_ERROR] ${redactSecrets(err?.message || err, config.botToken)}\n`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  })();

  return () => {
    polling = false;
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const ctx = createQalbeServer();
  const { server, config } = ctx;
  let stopBot = () => {};

  server.listen(config.port, config.host, async () => {
    process.stdout.write(
      `Qalbe Salim Backend listening on http://${config.host}:${config.port} (botMode=${config.botMode}, botConfigured=${Boolean(config.botToken)}, webhookSecret=${Boolean(config.webhookSecret)}, owners=${Number(Boolean(config.primaryOwnerId)) + Number(Boolean(config.secondaryOwnerId))}, supervisors=${config.supervisorIds.length})\n`,
    );
    stopBot = await bootstrapBotMode(ctx);
  });

  const gracefulShutdown = (signal) => {
    process.stdout.write(`[SHUTDOWN] Received ${signal}, closing gracefully...\n`);
    stopBot();
    server.close(() => {
      process.stdout.write('[SHUTDOWN] HTTP server closed cleanly.\n');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

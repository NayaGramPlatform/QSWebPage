/**
 * Qalbe Salim Official Telegram Bot & Mini App HTTP Server.
 * - Serves static Mini App frontend from public/ with strict path confinement & security headers
 * - Verifies Telegram WebApp initData HMAC-SHA256 on EVERY privileged endpoint
 * - Enforces Primary Owner, Secondary Owner & Supervisor RBAC strictly server-side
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
import { TelegramClient } from './telegramClient.js';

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
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (!isApi) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors https://web.telegram.org https://*.telegram.org 'self'; base-uri 'self'; object-src 'none'",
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

export function createQalbeServer(options = {}) {
  const config = options.config ?? loadConfig();
  const store = options.store ?? new ContentStore(config.dataDir);
  const audit = options.audit ?? new AuditLogger(config.runtimeDir, config.botToken);
  const client = options.client ?? new TelegramClient(config.botToken);
  const state = options.state ?? {
    startedAt: new Date().toISOString(),
    maintenanceMode: false,
    flags: [],
  };
  const flagsPath = path.resolve(config.runtimeDir, 'correction_flags.jsonl');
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
      // ===== PUBLIC SAFE ROUTES =====
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          service: 'qalbe-salim-telegram-backend',
          botHandle: config.botHandle,
          maintenanceMode: state.maintenanceMode,
          botConfigured: Boolean(config.botToken),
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

      // ===== TELEGRAM WEBHOOK =====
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

      // ===== PROTECTED ADMIN ROUTES (BACKEND RBAC REQUIRED) =====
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
            recentFlags: state.flags.slice(-20).reverse(),
            ...(isOwnerRole(auth.role)
              ? {
                  governance: {
                    primaryOwnerConfigured: Boolean(config.primaryOwnerId),
                    secondaryOwnerConfigured: Boolean(config.secondaryOwnerId),
                    supervisorCount: config.supervisorIds.length,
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
        // SPA fallback for client routes without file extensions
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
        sendJson(res, 500, { ok: false, error: 'INTERNAL_SERVER_ERROR' });
      }
    }
  });

  return { server, config, store, audit, state, botDispatcher };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { server, config } = createQalbeServer();
  server.listen(config.port, () => {
    // Intentionally log only non-sensitive operational status (never tokens or raw user IDs)
    process.stdout.write(
      `Qalbe Salim Telegram Backend ready on port ${config.port} (bot configured: ${Boolean(config.botToken)}, owners: ${Number(Boolean(config.primaryOwnerId)) + Number(Boolean(config.secondaryOwnerId))}, supervisors: ${config.supervisorIds.length})\n`,
    );
  });
}

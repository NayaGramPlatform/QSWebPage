/**
 * Append-only sanitized Audit Log for administrative actions & security events.
 * Automatically redacts any token-like strings and confines writes inside runtimeDir.
 */
import fs from 'node:fs';
import path from 'node:path';
import { maskUserId, redactSecrets } from './config.js';
import { isOwnerRole } from './rbac.js';

export class AuditLogger {
  constructor(runtimeDir, botToken = '') {
    this.baseDir = path.resolve(runtimeDir);
    this.botToken = botToken;
    this.logPath = path.resolve(this.baseDir, 'audit.log.jsonl');
    this.ring = [];
    this.maxRing = 250;
    this._ensureSafeDir();
  }

  _ensureSafeDir() {
    if (!this.logPath.startsWith(this.baseDir + path.sep)) {
      throw new Error('AUDIT_LOG_PATH_OUT_OF_BOUNDS');
    }
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  record({ actorId, actorRole, action, source, outcome, target = '', details = '' }) {
    const entry = {
      timestamp: new Date().toISOString(),
      actorMasked: maskUserId(actorId),
      actorRole: String(actorRole || 'USER').slice(0, 24),
      action: redactSecrets(String(action || 'unknown').slice(0, 64), this.botToken),
      source: String(source || 'system').slice(0, 24),
      outcome: outcome === 'ALLOWED' ? 'ALLOWED' : 'DENIED',
      target: redactSecrets(String(target || '').slice(0, 64), this.botToken),
      details: redactSecrets(String(details || '').slice(0, 240), this.botToken),
    };
    this.ring.push(entry);
    if (this.ring.length > this.maxRing) {
      this.ring.shift();
    }
    try {
      fs.appendFileSync(this.logPath, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Do not crash serving if ephemeral filesystem is read-only
    }
    return entry;
  }

  recentForRole(role, limit = 30) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));
    const entries = [...this.ring].reverse();
    if (isOwnerRole(role)) {
      return entries.slice(0, safeLimit);
    }
    // Supervisors only see non-sensitive review/stats entries (never owner-only actions or denied escalation details)
    const allowedActions = new Set(['admin_panel', 'view_stats', 'flag_correction', 'view_audit']);
    return entries
      .filter((e) => allowedActions.has(e.action))
      .slice(0, safeLimit);
  }
}

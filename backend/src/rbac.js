/**
 * Role-Based Access Control (RBAC) for @QalbeSalimOfficialBot & Mini App API.
 * Strictly enforced on the backend for every command, callback, and API request.
 *
 * Roles:
 *   - PRIMARY_OWNER:   Full administrative authority (QALBE_SALIM_OWNER_ID)
 *   - SECONDARY_OWNER: Equal administrative authority (QALBE_SALIM_OWNER_ID_2)
 *   - SUPERVISOR:      Limited operational & review authority (QALBE_SALIM_SUPERVISOR_IDS)
 *   - USER:            Public read-only Islamic content access (no admin permissions)
 */
import { normalizeTelegramId } from './config.js';

export const ROLES = Object.freeze({
  PRIMARY_OWNER: 'PRIMARY_OWNER',
  SECONDARY_OWNER: 'SECONDARY_OWNER',
  SUPERVISOR: 'SUPERVISOR',
  USER: 'USER',
});

export const PERMISSIONS = Object.freeze({
  VIEW_ADMIN_PANEL: 'view_admin_panel',
  VIEW_STATS: 'view_stats',
  MANAGE_FLAGS: 'manage_flags',
  VIEW_SUPERVISOR_AUDIT: 'view_supervisor_audit',
  VIEW_FULL_AUDIT: 'view_full_audit',
  TOGGLE_MAINTENANCE: 'toggle_maintenance',
  MANAGE_OWNERS: 'manage_owners',
  MANAGE_SUPERVISORS: 'manage_supervisors',
  SEND_BROADCAST: 'send_broadcast',
  SYNC_BOT_CONFIG: 'sync_bot_config',
  SUBMIT_DRAFT: 'submit_draft',
  APPROVE_DRAFT: 'approve_draft',
  PUBLISH_CHANNEL: 'publish_channel',
});

const OWNER_PERMS = Object.freeze([
  PERMISSIONS.VIEW_ADMIN_PANEL,
  PERMISSIONS.VIEW_STATS,
  PERMISSIONS.MANAGE_FLAGS,
  PERMISSIONS.VIEW_SUPERVISOR_AUDIT,
  PERMISSIONS.VIEW_FULL_AUDIT,
  PERMISSIONS.TOGGLE_MAINTENANCE,
  PERMISSIONS.MANAGE_OWNERS,
  PERMISSIONS.MANAGE_SUPERVISORS,
  PERMISSIONS.SEND_BROADCAST,
  PERMISSIONS.SYNC_BOT_CONFIG,
  PERMISSIONS.SUBMIT_DRAFT,
  PERMISSIONS.APPROVE_DRAFT,
  PERMISSIONS.PUBLISH_CHANNEL,
]);

const ROLE_PERMISSION_MAP = Object.freeze({
  [ROLES.PRIMARY_OWNER]: new Set(OWNER_PERMS),
  [ROLES.SECONDARY_OWNER]: new Set(OWNER_PERMS),
  [ROLES.SUPERVISOR]: new Set([
    PERMISSIONS.VIEW_ADMIN_PANEL,
    PERMISSIONS.VIEW_STATS,
    PERMISSIONS.MANAGE_FLAGS,
    PERMISSIONS.VIEW_SUPERVISOR_AUDIT,
    PERMISSIONS.SUBMIT_DRAFT,
  ]),
  [ROLES.USER]: new Set(),
});

export function resolveRole(userId, config) {
  const id = normalizeTelegramId(userId);
  if (!id || !config) return ROLES.USER;
  if (config.primaryOwnerId && id === config.primaryOwnerId) {
    return ROLES.PRIMARY_OWNER;
  }
  if (config.secondaryOwnerId && id === config.secondaryOwnerId) {
    return ROLES.SECONDARY_OWNER;
  }
  if (Array.isArray(config.supervisorIds) && config.supervisorIds.includes(id)) {
    return ROLES.SUPERVISOR;
  }
  return ROLES.USER;
}

export function isOwnerRole(role) {
  return role === ROLES.PRIMARY_OWNER || role === ROLES.SECONDARY_OWNER;
}

export function isAdminRole(role) {
  return isOwnerRole(role) || role === ROLES.SUPERVISOR;
}

export function listPermissions(role) {
  const set = ROLE_PERMISSION_MAP[role];
  return set ? [...set] : [];
}

export function hasPermission(role, permission) {
  const set = ROLE_PERMISSION_MAP[role];
  return Boolean(set && set.has(permission));
}

export function roleDisplayName(role) {
  switch (role) {
    case ROLES.PRIMARY_OWNER:
      return 'Primary Owner';
    case ROLES.SECONDARY_OWNER:
      return 'Secondary Owner';
    case ROLES.SUPERVISOR:
      return 'Supervisor';
    default:
      return 'Member';
  }
}

/**
 * Explicit anti-escalation safeguard: Supervisors and regular users can NEVER
 * elevate themselves or anyone else to Owner status. Owner IDs are strictly
 * controlled via server-side environment / GitHub Secrets.
 */
export function canAttemptOwnerPromotion(actorRole, targetRole) {
  if (targetRole === ROLES.PRIMARY_OWNER || targetRole === ROLES.SECONDARY_OWNER) {
    if (!isOwnerRole(actorRole)) {
      return { allowed: false, reason: 'SUPERVISOR_CANNOT_PROMOTE_TO_OWNER' };
    }
    return { allowed: false, reason: 'OWNER_IDS_MANAGED_VIA_SECRETS_ONLY' };
  }
  if (!isOwnerRole(actorRole)) {
    return { allowed: false, reason: 'OWNER_PERMISSION_REQUIRED' };
  }
  return { allowed: true, reason: 'OK' };
}

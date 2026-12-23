import type { AdminUser } from './auth-types'

/**
 * Accounts limited to the Meta 获客 (/admin/leads) and Meta 招商
 * (/admin/partners) pages only. Every other admin page, tab and API is
 * hidden or refused for them. Pure module (no server imports) so the
 * client AdminShell can use it too.
 */
const RESTRICTED_USERNAMES = new Set(['vnadmin01', 'vnadmin02'])

export function isRestrictedAdmin(user: Pick<AdminUser, 'username'>): boolean {
  return RESTRICTED_USERNAMES.has(user.username.trim().toLowerCase())
}

/** Where restricted accounts land when they hit a disallowed page. */
export const RESTRICTED_ADMIN_HOME = '/admin/leads'

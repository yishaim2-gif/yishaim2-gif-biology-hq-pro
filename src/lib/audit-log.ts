import type { DbSchema } from "./db";
import { randomHex } from "./web-crypto";

/**
 * Lightweight Admin Audit Log stored in existing db.settings (biohq_state).
 * Keeps up to 100 latest sensitive actions without passwords, API keys, or private content.
 */
export interface AdminAuditEntry {
  id: string;
  at: string;
  action: string;
  target?: string;
  summary: string;
}

const AUDIT_KEY = "admin_audit_log";
const MAX_ENTRIES = 100;

export function getAuditLog(db: DbSchema): AdminAuditEntry[] {
  const raw = db.settings[AUDIT_KEY];
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminAuditEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendAuditLog(
  db: DbSchema,
  entry: { action: string; target?: string; summary: string }
): void {
  const existing = getAuditLog(db);
  const next: AdminAuditEntry = {
    id: randomHex(6),
    at: new Date().toISOString(),
    action: entry.action.slice(0, 48),
    target: entry.target ? entry.target.slice(0, 60) : undefined,
    summary: entry.summary.slice(0, 160),
  };
  db.settings[AUDIT_KEY] = JSON.stringify([next, ...existing].slice(0, MAX_ENTRIES));
}

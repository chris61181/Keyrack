import type { EncryptedVaultEnvelope } from '../types/crypto';
import type {
  ApiKeyCredential,
  CredentialItem,
  PatCredential,
  SshKeyCredential,
} from '../types/vault';

export interface EnvExportEntry {
  item: ApiKeyCredential | PatCredential;
  varName: string;
  includeApiSecret?: boolean;
}

export function sanitizeEnvVarName(raw: string, fallback = 'SECRET_KEY'): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
}

export function getDefaultEnvVarName(item: ApiKeyCredential | PatCredential): string {
  if (item.type === 'api_key' && item.envVarName.trim()) {
    return sanitizeEnvVarName(item.envVarName, 'API_KEY');
  }
  const suffix = item.type === 'pat' ? '_TOKEN' : '_API_KEY';
  const base = sanitizeEnvVarName(item.label, item.type === 'pat' ? 'ACCESS_TOKEN' : 'API_KEY');
  return base.endsWith('_KEY') || base.endsWith('_TOKEN') || base.endsWith('_PAT')
    ? base
    : `${base}${suffix}`;
}

function formatEnvValue(value: string): string {
  if (value.includes('\n') || value.includes('\r')) {
    const escaped = value
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r\n/g, '\\n')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\n');
    return `"${escaped}"`;
  }
  if (/[\s#"'`$=]/.test(value)) {
    const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `"${escaped}"`;
  }
  return value;
}

export function buildEnvSnippet(entries: EnvExportEntry[]): string {
  const lines: string[] = [];

  for (const entry of entries) {
    const keyName = sanitizeEnvVarName(entry.varName, getDefaultEnvVarName(entry.item));
    if (entry.item.type === 'api_key') {
      lines.push(`${keyName}=${formatEnvValue(entry.item.apiKey)}`);
      if (entry.includeApiSecret && entry.item.apiSecret?.trim()) {
        lines.push(`${keyName}_SECRET=${formatEnvValue(entry.item.apiSecret)}`);
      }
    } else {
      lines.push(`${keyName}=${formatEnvValue(entry.item.token)}`);
    }
  }

  return lines.join('\n');
}

export function buildSshCommand(item: SshKeyCredential): string {
  const userPart = item.username.trim() ? `${item.username.trim()}@` : '';
  const hostPart = item.hostAddress.trim() || item.hostAlias.trim() || 'host';
  const port = Number.isInteger(item.port) && item.port > 0 ? item.port : 22;
  return `ssh ${userPart}${hostPart} -p ${port}`;
}

export function buildSshConfigBlock(item: SshKeyCredential): string {
  const alias = item.hostAlias.trim() || sanitizeHostFile(item.label) || 'my-host';
  const keyFile = sanitizeHostFile(alias);
  const lines = [`Host ${alias}`];

  if (item.hostAddress.trim()) {
    lines.push(`  HostName ${item.hostAddress.trim()}`);
  }
  if (item.username.trim()) {
    lines.push(`  User ${item.username.trim()}`);
  }
  const port = Number.isInteger(item.port) && item.port > 0 ? item.port : 22;
  lines.push(`  Port ${port}`);
  lines.push(`  IdentityFile ~/.ssh/${keyFile}`);
  lines.push(`  IdentitiesOnly yes`);

  return lines.join('\n');
}

function sanitizeHostFile(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'id_keyrack'
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function addOneDayToIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
}

/**
 * Generates an RFC 5545 `.ics` calendar reminder for an expiring credential.
 * Strictly excludes all secret values.
 */
export function buildExpirationIcs(item: CredentialItem, now: Date = new Date()): string | null {
  if (!item.expiresAt) return null;
  const datePart = item.expiresAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;

  const dtStart = datePart.replace(/-/g, '');
  const dtEnd = addOneDayToIsoDate(datePart);
  const dtStamp = formatUtcTimestamp(now);
  const typeLabel =
    item.type === 'api_key' ? 'API Key' : item.type === 'pat' ? 'Access Token (PAT)' : 'SSH Key';
  const summary = `Keyrack: Rotate ${item.label} (${item.provider || typeLabel})`;
  const description = [
    `Credential: ${item.label}`,
    `Type: ${typeLabel}`,
    item.provider ? `Provider: ${item.provider}` : null,
    `Environment: ${item.environment.toUpperCase()}`,
    `Expires: ${datePart}`,
    'Reminder generated locally by Keyrack (no secret values included).',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Keyrack//Local Credential Vault//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:keyrack-expiry-${item.id}@local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${item.label} expires in 7 days`)}`,
    'TRIGGER:-P7D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${item.label} expires tomorrow`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function formatBackupFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  return `keyrack-${yyyy}-${mm}-${dd}.enc.json`;
}

export function serializeEncryptedBackup(envelope: EncryptedVaultEnvelope): string {
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

/**
 * Merges imported credential items into existing items by ID.
 * Keeps newer `updatedAt` when IDs collide, and appends unseen items.
 */
export function mergeCredentialItems(
  existing: CredentialItem[],
  incoming: CredentialItem[],
): { merged: CredentialItem[]; added: number; updated: number; unchanged: number } {
  const byId = new Map<string, CredentialItem>();
  for (const item of existing) {
    byId.set(item.id, item);
  }

  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (const item of incoming) {
    const current = byId.get(item.id);
    if (!current) {
      byId.set(item.id, item);
      added += 1;
    } else if (item.updatedAt > current.updatedAt) {
      byId.set(item.id, item);
      updated += 1;
    } else {
      unchanged += 1;
    }
  }

  return {
    merged: Array.from(byId.values()),
    added,
    updated,
    unchanged,
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

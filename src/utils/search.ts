import type {
  CredentialItem,
  ExpirationStatus,
  FilterCategory,
} from '../types/vault';

const MS_PER_DAY = 86_400_000;
export const EXPIRING_WINDOW_DAYS = 14;

/**
 * Parses an ISO date string (YYYY-MM-DD or full ISO timestamp) to a local midnight timestamp
 * so day-difference calculations are consistent across timezones.
 */
export function parseExpiryMidnight(expiresAt: string): number | null {
  const trimmed = expiresAt.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
      return null;
    }
    return d.getTime();
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
}

export function getDaysUntilExpiry(
  expiresAt?: string,
  now: Date = new Date(),
): number | null {
  if (!expiresAt) return null;
  const expiryMs = parseExpiryMidnight(expiresAt);
  if (expiryMs === null) return null;
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((expiryMs - todayMs) / MS_PER_DAY);
}

export function getExpirationStatus(
  expiresAt?: string,
  now: Date = new Date(),
): ExpirationStatus {
  const days = getDaysUntilExpiry(expiresAt, now);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days < EXPIRING_WINDOW_DAYS) return 'expiring';
  return 'healthy';
}

export function formatExpirationBadge(
  expiresAt?: string,
  now: Date = new Date(),
): { status: ExpirationStatus; text: string } {
  const days = getDaysUntilExpiry(expiresAt, now);
  if (days === null) return { status: 'none', text: 'No expiry' };
  if (days < 0) {
    const abs = Math.abs(days);
    return { status: 'expired', text: `Expired ${abs}d ago` };
  }
  if (days === 0) return { status: 'expiring', text: 'Expires today' };
  if (days < EXPIRING_WINDOW_DAYS) {
    return { status: 'expiring', text: `Expires in ${days}d` };
  }
  return { status: 'healthy', text: `Exp ${expiresAt?.slice(0, 10)}` };
}

/**
 * Safe client-side search strictly across non-secret metadata fields:
 * `label`, `provider`, `tags`, and `hostAlias` (for SSH keys).
 * NEVER inspects secret values (`apiKey`, `apiSecret`, `token`, `privateKey`, `passphrase`).
 */
export function matchesSafeSearch(item: CredentialItem, rawQuery: string): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return true;

  const searchableParts = [
    item.label,
    item.provider,
    ...item.tags,
    item.type === 'ssh_key' ? item.hostAlias : '',
  ];

  const haystack = searchableParts.join(' ').toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function matchesFilterCategory(
  item: CredentialItem,
  filter: FilterCategory,
  now: Date = new Date(),
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'expiring':
      return getExpirationStatus(item.expiresAt, now) === 'expiring';
    case 'expired':
      return getExpirationStatus(item.expiresAt, now) === 'expired';
    case 'api_key':
      return item.type === 'api_key';
    case 'pat':
      return item.type === 'pat';
    case 'ssh_key':
      return item.type === 'ssh_key';
  }
}

export interface FilterCounts {
  all: number;
  expiring: number;
  expired: number;
  api_key: number;
  pat: number;
  ssh_key: number;
}

export function computeFilterCounts(
  items: CredentialItem[],
  now: Date = new Date(),
): FilterCounts {
  const counts: FilterCounts = {
    all: items.length,
    expiring: 0,
    expired: 0,
    api_key: 0,
    pat: 0,
    ssh_key: 0,
  };

  for (const item of items) {
    counts[item.type] += 1;
    const status = getExpirationStatus(item.expiresAt, now);
    if (status === 'expiring') counts.expiring += 1;
    if (status === 'expired') counts.expired += 1;
  }

  return counts;
}

/**
 * Sorts items with urgent items (expired, then expiring soon) surfaced first,
 * followed by most recently updated.
 */
export function sortCredentials(
  items: CredentialItem[],
  now: Date = new Date(),
): CredentialItem[] {
  const rank = (status: ExpirationStatus): number => {
    switch (status) {
      case 'expired':
        return 0;
      case 'expiring':
        return 1;
      case 'healthy':
        return 2;
      case 'none':
        return 3;
    }
  };

  return [...items].sort((a, b) => {
    const statusA = getExpirationStatus(a.expiresAt, now);
    const statusB = getExpirationStatus(b.expiresAt, now);
    const diff = rank(statusA) - rank(statusB);
    if (diff !== 0) return diff;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

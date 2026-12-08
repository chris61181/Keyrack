import {
  AlertCircle,
  Clock,
  KeyRound,
  Plus,
  Shield,
  Terminal,
} from 'lucide-react';
import type { CredentialItem } from '../types/vault';
import { formatExpirationBadge } from '../utils/search';

interface CredentialListProps {
  items: CredentialItem[];
  totalCount: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
}

export function CredentialList({
  items,
  totalCount,
  selectedId,
  onSelect,
  onCreateNew,
}: CredentialListProps) {
  if (totalCount === 0) {
    return (
      <div className="surface-card flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#252A34] bg-[#161A23] text-sky-400">
          <KeyRound aria-hidden="true" className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-[#F3F5F8]">Vault is ready</h2>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#94A0B4]">
          Add your first API key, Personal Access Token, or SSH keypair. Everything stays
          encrypted in local IndexedDB.
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="btn-primary mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:min-h-9"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Add First Credential
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="surface-card rounded-2xl px-5 py-10 text-center">
        <p className="text-sm font-medium text-[#CBD5E1]">No matching credentials</p>
        <p className="mt-1 text-xs text-[#8B95A8]">
          Search checks label, provider, tags, and SSH host alias (never raw secrets).
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-2" aria-label="Credential inventory">
      {items.map((item) => {
        const isSelected = item.id === selectedId;
        const expiry = formatExpirationBadge(item.expiresAt);

        const subtitle =
          item.type === 'api_key'
            ? item.envVarName || item.projectOrAccount || 'API Key'
            : item.type === 'pat'
              ? item.scopes || item.targetRepos || 'Access Token'
              : item.hostAlias
                ? `ssh ${item.hostAlias}`
                : item.hostAddress || 'SSH Keypair';

        return (
          <li key={item.id}>
            <button
              type="button"
              id={`credential-row-${item.id}`}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelect(item.id)}
              className={`group flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                isSelected
                  ? 'border-sky-400/50 bg-[#151A24] shadow-sm'
                  : 'border-[#20252F] bg-[#111318] hover:border-[#303746] hover:bg-[#141820]'
              }`}
            >
              <TypeBadgeIcon type={item.type} />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#F3F5F8]">
                    {item.label}
                  </span>
                  <EnvironmentTag environment={item.environment} />
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  {item.provider && (
                    <span className="truncate text-[#A3AEBF]">{item.provider}</span>
                  )}
                  {item.provider && (
                    <span aria-hidden="true" className="text-[#4B5568]">
                      ·
                    </span>
                  )}
                  <span className="truncate font-mono text-[11px] text-[#8B95A8]">
                    {subtitle}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {item.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#252A34] bg-[#181C24] px-1.5 py-0.5 font-mono text-[10px] text-[#94A0B4]"
                      >
                        #{tag}
                      </span>
                    ))}
                    {item.tags.length > 3 && (
                      <span className="font-mono text-[10px] text-[#8B95A8]">
                        +{item.tags.length - 3}
                      </span>
                    )}
                  </div>

                  {expiry.status !== 'none' && (
                    <ExpiryPill status={expiry.status} text={expiry.text} />
                  )}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function TypeBadgeIcon({ type }: { type: CredentialItem['type'] }) {
  if (type === 'api_key') {
    return (
      <div
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#26303D] bg-[#131922] text-sky-400"
      >
        <KeyRound className="h-4 w-4" />
      </div>
    );
  }
  if (type === 'pat') {
    return (
      <div
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2C2A22] bg-[#191711] text-amber-300"
      >
        <Shield className="h-4 w-4" />
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#20322B] bg-[#101C18] text-emerald-400"
    >
      <Terminal className="h-4 w-4" />
    </div>
  );
}

export function EnvironmentTag({ environment }: { environment: CredentialItem['environment'] }) {
  const styles = {
    prod: 'border-red-500/25 bg-red-500/10 text-red-200',
    dev: 'border-sky-500/25 bg-sky-500/10 text-sky-200',
    personal: 'border-[#2D3340] bg-[#191D26] text-[#CBD5E1]',
  }[environment];

  return (
    <span
      className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${styles}`}
    >
      {environment}
    </span>
  );
}

export function ExpiryPill({
  status,
  text,
}: {
  status: 'none' | 'healthy' | 'expiring' | 'expired';
  text: string;
}) {
  if (status === 'expired') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-200">
        <AlertCircle aria-hidden="true" className="h-3 w-3" />
        {text}
      </span>
    );
  }
  if (status === 'expiring') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-200">
        <Clock aria-hidden="true" className="h-3 w-3" />
        {text}
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
      {text}
    </span>
  );
}

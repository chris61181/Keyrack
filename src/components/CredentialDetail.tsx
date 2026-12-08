import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Copy,
  Edit3,
  FileCode,
  KeyRound,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useVault } from '../state/VaultContext';
import type { CredentialItem } from '../types/vault';
import {
  buildExpirationIcs,
  buildSshCommand,
  buildSshConfigBlock,
  downloadTextFile,
} from '../utils/exporters';
import { formatExpirationBadge } from '../utils/search';
import { EnvironmentTag, ExpiryPill, TypeBadgeIcon } from './CredentialList';
import { SecretField } from './SecretField';

interface CredentialDetailProps {
  item: CredentialItem | null;
  onEdit: (item: CredentialItem) => void;
  onDelete: (id: string) => Promise<void>;
  onCloseMobile?: () => void;
}

export function CredentialDetail({
  item,
  onEdit,
  onDelete,
  onCloseMobile,
}: CredentialDetailProps) {
  const { copyPlain } = useVault();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [item?.id]);

  if (!item) {
    return (
      <div className="surface-card hidden h-full min-h-[420px] flex-col items-center justify-center rounded-2xl p-8 text-center lg:flex">
        <div
          aria-hidden="true"
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#252A34] bg-[#141821] text-[#8B95A8]"
        >
          <KeyRound className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-[#CBD5E1]">Select a credential to inspect</p>
        <p className="mt-1 max-w-xs text-xs text-[#8B95A8]">
          Secrets remain masked until revealed. Copying any secret triggers a 30-second clipboard
          auto-clear timer.
        </p>
      </div>
    );
  }

  const expiry = formatExpirationBadge(item.expiresAt);
  const typeLabel =
    item.type === 'api_key'
      ? 'API Key'
      : item.type === 'pat'
        ? 'Access Token / PAT'
        : 'SSH Keypair';

  const handleDownloadIcs = () => {
    const ics = buildExpirationIcs(item);
    if (!ics) return;
    const slug = item.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    downloadTextFile(`keyrack-expiry-${slug || 'reminder'}.ics`, ics, 'text/calendar;charset=utf-8');
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(item.id);
      onCloseMobile?.();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="surface-panel flex flex-col rounded-2xl">
      {/* Top Action Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#20252F] px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Back to credential list"
              className="btn-secondary flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg lg:hidden"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          <TypeBadgeIcon type={item.type} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-base font-semibold tracking-tight text-[#F3F5F8] sm:text-lg">
                {item.label}
              </h2>
              <EnvironmentTag environment={item.environment} />
            </div>
            <p className="mt-0.5 text-xs text-[#A3AEBF]">
              {item.provider ? `${item.provider} · ` : ''}
              <span className="font-mono text-[11px] text-[#8B95A8]">{typeLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            id="detail-edit-btn"
            aria-label="Edit credential"
            onClick={() => onEdit(item)}
            className="btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs sm:min-h-8 sm:min-w-0"
          >
            <Edit3 aria-hidden="true" className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Edit</span>
          </button>
          {!confirmDelete && (
            <button
              type="button"
              id="detail-delete-btn"
              onClick={() => setConfirmDelete(true)}
              className="btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-xs text-[#A3AEBF] hover:text-red-300 sm:min-h-8 sm:min-w-8"
              aria-label="Delete credential"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Delete Confirmation */}
      {confirmDelete && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-red-500/25 bg-red-500/10 px-4 py-3 sm:px-6"
        >
          <p className="text-xs text-red-200">
            Delete <span className="font-semibold">{item.label}</span> from your encrypted vault?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="confirm-delete-credential-btn"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="btn-danger min-h-10 rounded-md px-3 py-1.5 text-xs sm:min-h-8"
            >
              {deleting ? 'Deleting…' : 'Confirm Delete'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="btn-secondary min-h-10 rounded-md px-3 py-1.5 text-xs sm:min-h-8"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="space-y-5 px-4 py-5 sm:px-6">
        {/* Expiration Callout + .ics Calendar Reminder */}
        {item.expiresAt && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#252A34] bg-[#0F1218] px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <ExpiryPill status={expiry.status} text={expiry.text} />
              <span className="font-mono text-xs text-[#A3AEBF] tabular-nums">
                {item.expiresAt.slice(0, 10)}
              </span>
            </div>
            <button
              type="button"
              id="download-ics-btn"
              onClick={handleDownloadIcs}
              className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:min-h-8 sm:px-2.5"
            >
              <CalendarPlus aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
              <span>.ics Reminder</span>
            </button>
          </div>
        )}

        {/* Type-specific Fields */}
        {item.type === 'api_key' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <MetadataBox
                label="Env Variable"
                value={item.envVarName || '—'}
                mono
                onCopy={
                  item.envVarName
                    ? () => void copyPlain(item.envVarName, 'Env variable name')
                    : undefined
                }
              />
              <MetadataBox label="Project / Account" value={item.projectOrAccount || '—'} />
            </div>

            <SecretField id="detail-api-key" label="API Key" value={item.apiKey} isSecret />

            {item.apiSecret && (
              <SecretField
                id="detail-api-secret"
                label="API Secret / PEM Block"
                value={item.apiSecret}
                multiline
                isSecret
              />
            )}
          </div>
        )}

        {item.type === 'pat' && (
          <div className="space-y-4">
            <SecretField
              id="detail-pat-token"
              label="Personal Access Token"
              value={item.token}
              isSecret
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <MetadataBox label="Scopes" value={item.scopes || '—'} mono />
              <MetadataBox label="Target Repositories" value={item.targetRepos || '—'} mono />
            </div>
          </div>
        )}

        {item.type === 'ssh_key' && (
          <div className="space-y-4">
            {/* SSH Quick-Actions */}
            <div className="space-y-3 rounded-xl border border-[#252A34] bg-[#0D1016] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  SSH Quick-Actions
                </span>
                <span className="font-mono text-[11px] text-[#8B95A8]">
                  {item.hostAlias || 'host'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  id="ssh-copy-pub-btn"
                  disabled={!item.publicKey.trim()}
                  onClick={() => void copyPlain(item.publicKey.trim(), 'SSH public key (.pub)')}
                  className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:min-h-8"
                >
                  <Copy aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
                  Copy .pub Key
                </button>

                <button
                  type="button"
                  id="ssh-copy-cmd-btn"
                  onClick={() => void copyPlain(buildSshCommand(item), 'SSH command')}
                  className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:min-h-8"
                >
                  <Terminal aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
                  Copy ssh Command
                </button>

                <button
                  type="button"
                  id="ssh-copy-config-btn"
                  onClick={() =>
                    void copyPlain(buildSshConfigBlock(item), '~/.ssh/config host block')
                  }
                  className="btn-secondary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:min-h-8"
                >
                  <FileCode aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
                  Copy ~/.ssh/config
                </button>
              </div>

              <div className="space-y-2 pt-1">
                <div className="surface-recessed overflow-x-auto rounded-lg px-3 py-2 font-mono text-[11px] text-[#CBD5E1]">
                  {buildSshCommand(item)}
                </div>
                <pre
                  id="ssh-config-preview"
                  className="surface-recessed overflow-x-auto rounded-lg px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[#B2BDD0]"
                >
                  {buildSshConfigBlock(item)}
                </pre>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <MetadataBox label="Host Alias" value={item.hostAlias || '—'} mono />
              <MetadataBox
                label="Host Address & Port"
                value={
                  item.hostAddress
                    ? `${item.hostAddress}:${item.port || 22}`
                    : `Port ${item.port || 22}`
                }
                mono
              />
              <MetadataBox label="Username" value={item.username || '—'} mono />
              <MetadataBox
                label="Fingerprint"
                value={item.fingerprint || '—'}
                mono
                onCopy={
                  item.fingerprint
                    ? () => void copyPlain(item.fingerprint, 'SSH fingerprint')
                    : undefined
                }
              />
            </div>

            {item.publicKey && (
              <SecretField
                id="detail-ssh-pub"
                label="Public Key (.pub)"
                value={item.publicKey}
                multiline
                isSecret={false}
              />
            )}

            <SecretField
              id="detail-ssh-priv"
              label="Private Key"
              value={item.privateKey}
              multiline
              isSecret
            />

            {item.passphrase && (
              <SecretField
                id="detail-ssh-passphrase"
                label="Key Passphrase"
                value={item.passphrase}
                isSecret
              />
            )}
          </div>
        )}

        {/* Tags */}
        {item.tags.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A0B4]">
              Tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-[#252A34] bg-[#141821] px-2 py-1 font-mono text-[11px] text-[#CBD5E1]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Notes */}
        {item.notes.trim() && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A0B4]">
              Notes
            </span>
            <div className="surface-recessed rounded-lg px-3.5 py-3 text-xs leading-relaxed whitespace-pre-wrap text-[#CBD5E1]">
              {item.notes}
            </div>
          </div>
        )}

        {/* Footer Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E232D] pt-3 font-mono text-[11px] text-[#8B95A8] tabular-nums">
          <span>Created {item.createdAt.slice(0, 10)}</span>
          <span>Updated {item.updatedAt.slice(0, 10)}</span>
        </div>
      </div>
    </article>
  );
}

function MetadataBox({
  label,
  value,
  mono = false,
  onCopy,
}: {
  label: string;
  value: string;
  mono?: boolean;
  onCopy?: () => void;
}) {
  return (
    <div className="surface-recessed rounded-lg px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#8B95A8]">
          {label}
        </span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="-my-1.5 -mr-1.5 flex min-h-9 min-w-9 items-center justify-center rounded-md text-[#94A0B4] transition-colors hover:bg-[#191E28] hover:text-sky-300"
            aria-label={`Copy ${label}`}
          >
            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <p
        className={`mt-1 text-xs leading-relaxed text-[#E5EAF2] ${
          mono ? 'break-all font-mono' : 'break-words'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

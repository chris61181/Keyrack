import { useMemo, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, FileCode2, X } from 'lucide-react';
import { useDialogFocus } from '../state/useDialogFocus';
import { useVault } from '../state/VaultContext';
import type { ApiKeyCredential, PatCredential } from '../types/vault';
import {
  buildEnvSnippet,
  getDefaultEnvVarName,
  sanitizeEnvVarName,
  type EnvExportEntry,
} from '../utils/exporters';

interface EnvBuilderModalProps {
  items: Array<ApiKeyCredential | PatCredential>;
  onClose: () => void;
}

export function EnvBuilderModal({ items, onClose }: EnvBuilderModalProps) {
  const { copySecret } = useVault();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, onClose);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => items.map((i) => i.id));
  const [customNames, setCustomNames] = useState<Record<string, string>>({});
  const [includeSecretMap, setIncludeSecretMap] = useState<Record<string, boolean>>({});
  const [revealPreview, setRevealPreview] = useState(false);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const entries = useMemo<EnvExportEntry[]>(() => {
    return items
      .filter((item) => selectedIds.includes(item.id))
      .map((item) => ({
        item,
        varName: customNames[item.id] ?? getDefaultEnvVarName(item),
        includeApiSecret: Boolean(includeSecretMap[item.id]),
      }));
  }, [items, selectedIds, customNames, includeSecretMap]);

  const rawSnippet = useMemo(() => buildEnvSnippet(entries), [entries]);

  const maskedSnippet = useMemo(() => {
    return entries
      .flatMap((entry) => {
        const keyName = sanitizeEnvVarName(entry.varName, getDefaultEnvVarName(entry.item));
        const lines = [`${keyName}=••••••••••••••••••••`];
        if (
          entry.item.type === 'api_key' &&
          entry.includeApiSecret &&
          entry.item.apiSecret?.trim()
        ) {
          lines.push(`${keyName}_SECRET=••••••••••••••••••••`);
        }
        return lines;
      })
      .join('\n');
  }, [entries]);

  const handleCopyEnv = async () => {
    if (!rawSnippet) return;
    await copySecret(rawSnippet, `.env snippet (${entries.length} keys)`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="env-builder-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="surface-panel flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#20252F] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileCode2 aria-hidden="true" className="h-4 w-4 text-sky-400" />
            <h2 id="env-builder-title" className="text-base font-semibold text-[#F3F5F8]">
              .env Snippet Builder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close .env builder"
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[#94A0B4] hover:bg-[#1A1E27] hover:text-[#F3F5F8]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {items.length === 0 ? (
            <p className="rounded-xl border border-[#222731] bg-[#0D1016] p-6 text-center text-xs text-[#94A0B4]">
              No API Keys or PATs in your vault yet. Add one first to generate a{' '}
              <span className="font-mono">.env</span> block.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A0B4]">
                    Select Credentials ({selectedIds.length} / {items.length})
                  </span>
                  <div className="flex gap-3 text-xs sm:text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(items.map((i) => i.id))}
                      className="min-h-8 rounded px-1.5 text-sky-400 hover:text-sky-300"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="min-h-8 rounded px-1.5 text-[#94A0B4] hover:text-[#E2E8F0]"
                    >
                      None
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {items.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    const varName = customNames[item.id] ?? getDefaultEnvVarName(item);
                    const hasApiSecret = item.type === 'api_key' && Boolean(item.apiSecret?.trim());

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          checked
                            ? 'border-sky-400/40 bg-[#141923]'
                            : 'border-[#20252F] bg-[#0E1117]'
                        }`}
                      >
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <label
                            htmlFor={`env-select-${item.id}`}
                            className="flex min-h-10 min-w-0 cursor-pointer items-center gap-3 sm:min-h-0"
                          >
                            <input
                              type="checkbox"
                              id={`env-select-${item.id}`}
                              checked={checked}
                              onChange={() => toggleItem(item.id)}
                              className="peer sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-400 ${
                                checked
                                  ? 'border-sky-400 bg-sky-400 text-[#0A0B0E]'
                                  : 'border-[#3A4252] bg-[#0C0E13]'
                              }`}
                            >
                              {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#F3F5F8]">
                                {item.label}
                              </p>
                              <p className="truncate text-[11px] text-[#94A0B4]">
                                {item.provider || item.type.toUpperCase()} · {item.environment}
                              </p>
                            </div>
                          </label>

                          <div className="flex items-center gap-2 sm:w-56">
                            <input
                              type="text"
                              aria-label={`Environment variable name for ${item.label}`}
                              value={varName}
                              onChange={(e) =>
                                setCustomNames((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              className="input-hardware px-2.5 py-2 font-mono text-xs sm:py-1.5 sm:text-[11px]"
                            />
                          </div>
                        </div>

                        {checked && hasApiSecret && (
                          <label className="mt-2.5 flex min-h-9 cursor-pointer items-center gap-2 pl-8 text-xs text-[#A3AEBF] sm:min-h-0 sm:text-[11px]">
                            <input
                              type="checkbox"
                              checked={Boolean(includeSecretMap[item.id])}
                              onChange={(e) =>
                                setIncludeSecretMap((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 accent-sky-400"
                            />
                            Also export{' '}
                            <span className="font-mono">
                              {sanitizeEnvVarName(varName)}_SECRET
                            </span>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A0B4]">
                    Generated Output
                  </span>
                  <button
                    type="button"
                    id="env-preview-toggle-btn"
                    aria-pressed={revealPreview}
                    onClick={() => setRevealPreview((v) => !v)}
                    className="btn-secondary inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs sm:min-h-7 sm:text-[11px]"
                  >
                    {revealPreview ? (
                      <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    {revealPreview ? 'Mask Values' : 'Reveal Preview'}
                  </button>
                </div>

                <pre
                  id="env-snippet-preview"
                  className="surface-recessed max-h-48 overflow-auto rounded-xl p-3.5 font-mono text-xs leading-relaxed text-[#E5EAF2]"
                >
                  {entries.length > 0
                    ? revealPreview
                      ? rawSnippet
                      : maskedSnippet
                    : '# Select one or more credentials above'}
                </pre>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#20252F] px-5 py-4 pb-safe sm:pb-4">
          <span className="text-[11px] text-[#94A0B4]">
            Copies with automatic 30s clipboard clear.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary min-h-10 rounded-lg px-3.5 py-2 text-xs sm:min-h-9"
            >
              Close
            </button>
            <button
              type="button"
              id="copy-env-snippet-btn"
              data-dialog-initial-focus
              disabled={!rawSnippet}
              onClick={() => void handleCopyEnv()}
              className="btn-primary inline-flex min-h-10 items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:min-h-9"
            >
              <Copy aria-hidden="true" className="h-3.5 w-3.5" />
              Copy .env Block
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

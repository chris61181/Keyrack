import { useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, FileCode2, X } from 'lucide-react';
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
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-panel flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#20252F] px-5 py-4">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-sky-400" />
            <h2 id="env-builder-title" className="text-base font-semibold text-[#F3F5F8]">
              .env Snippet Builder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close .env builder"
            className="rounded-lg p-1.5 text-[#8C96A8] hover:bg-[#1A1E27] hover:text-[#F3F5F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {items.length === 0 ? (
            <p className="rounded-xl border border-[#222731] bg-[#0D1016] p-6 text-center text-xs text-[#8C96A8]">
              No API Keys or PATs in your vault yet. Add one first to generate a{' '}
              <span className="font-mono">.env</span> block.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#8C96A8]">
                    Select Credentials ({selectedIds.length} / {items.length})
                  </span>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(items.map((i) => i.id))}
                      className="text-sky-400 hover:text-sky-300"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[#8C96A8] hover:text-[#CBD5E1]"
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
                          <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              id={`env-select-${item.id}`}
                              onClick={() => toggleItem(item.id)}
                              className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                                checked
                                  ? 'border-sky-400 bg-sky-400 text-[#0A0B0E]'
                                  : 'border-[#3A4252] bg-[#0C0E13]'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#F3F5F8]">
                                {item.label}
                              </p>
                              <p className="truncate text-[11px] text-[#8C96A8]">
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
                              className="input-hardware px-2.5 py-1.5 font-mono text-[11px]"
                            />
                          </div>
                        </div>

                        {checked && hasApiSecret && (
                          <label className="mt-2.5 flex cursor-pointer items-center gap-2 pl-7 text-[11px] text-[#9AA3B2]">
                            <input
                              type="checkbox"
                              checked={Boolean(includeSecretMap[item.id])}
                              onChange={(e) =>
                                setIncludeSecretMap((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.checked,
                                }))
                              }
                              className="accent-sky-400"
                            />
                            Also export <span className="font-mono">{sanitizeEnvVarName(varName)}_SECRET</span>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#8C96A8]">
                    Generated Output
                  </span>
                  <button
                    type="button"
                    id="env-preview-toggle-btn"
                    onClick={() => setRevealPreview((v) => !v)}
                    className="btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px]"
                  >
                    {revealPreview ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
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

        <div className="flex items-center justify-between gap-3 border-t border-[#20252F] px-5 py-4 pb-safe sm:pb-4">
          <span className="text-[11px] text-[#8C96A8]">
            Copies with automatic 30s clipboard clear.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary rounded-lg px-3.5 py-2 text-xs"
            >
              Close
            </button>
            <button
              type="button"
              id="copy-env-snippet-btn"
              disabled={!rawSnippet}
              onClick={() => void handleCopyEnv()}
              className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy .env Block
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

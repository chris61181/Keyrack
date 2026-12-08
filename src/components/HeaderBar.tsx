import { useEffect, useRef } from 'react';
import {
  FileCode2,
  Lock,
  Plus,
  Search,
  Settings2,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';

interface HeaderBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNewCredential: () => void;
  onOpenEnvBuilder: () => void;
  onOpenSettings: () => void;
  onLockNow: () => void;
  autoLockMinutes: number;
}

export function HeaderBar({
  searchQuery,
  onSearchChange,
  onNewCredential,
  onOpenEnvBuilder,
  onOpenSettings,
  onLockNow,
  autoLockMinutes,
}: HeaderBarProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-[#1E232D] bg-[#0A0B0E]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-3.5 py-3 sm:px-5 lg:flex-row lg:items-center lg:gap-4">
        {/* Row 1: Brand + Primary Actions */}
        <div className="flex items-center justify-between gap-2 lg:contents">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span
              title="Strict CSP connect-src 'none' · Zero outbound network traffic"
              className="hidden items-center gap-1.5 rounded-full border border-[#222731] bg-[#111318] px-2 py-0.5 font-mono text-[10px] text-[#94A0B4] sm:inline-flex"
            >
              <WifiOff aria-hidden="true" className="h-3 w-3 text-emerald-400" />
              0 Net
            </span>
          </div>

          {/* Search input: placed in center on desktop, row 2 on mobile */}
          <div className="hidden flex-1 lg:block lg:max-w-lg">
            <SearchInput
              inputRef={searchInputRef}
              value={searchQuery}
              onChange={onSearchChange}
              id="vault-search-desktop"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="open-env-builder-btn"
              onClick={onOpenEnvBuilder}
              aria-label="Open .env snippet builder"
              className="btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs sm:min-h-9 sm:min-w-0 sm:px-3"
              title="Build .env snippet from API keys and PATs"
            >
              <FileCode2 aria-hidden="true" className="h-4 w-4 text-sky-400 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">.env</span>
            </button>

            <button
              type="button"
              id="open-settings-btn"
              onClick={onOpenSettings}
              aria-label="Vault security and backups"
              className="btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs sm:min-h-9 sm:min-w-0 sm:px-3"
              title="Security, Biometrics & Encrypted Backups"
            >
              <Settings2 aria-hidden="true" className="h-4 w-4 text-[#A3AEBF] sm:h-3.5 sm:w-3.5" />
              <span className="hidden md:inline">Vault</span>
            </button>

            <button
              type="button"
              id="lock-now-btn"
              onClick={onLockNow}
              aria-label="Lock vault now"
              className="btn-secondary inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs sm:min-h-9 sm:min-w-0 sm:px-3"
              title={
                autoLockMinutes > 0
                  ? `Lock vault immediately (auto-lock: ${autoLockMinutes}m)`
                  : 'Lock vault immediately'
              }
            >
              <Lock aria-hidden="true" className="h-4 w-4 text-amber-400 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>

            <button
              type="button"
              id="new-credential-btn"
              onClick={onNewCredential}
              className="btn-primary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs sm:min-h-9 sm:px-3"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Row */}
        <div className="lg:hidden">
          <SearchInput
            value={searchQuery}
            onChange={onSearchChange}
            id="vault-search-mobile"
          />
        </div>
      </div>
    </header>
  );
}

function SearchInput({
  id,
  value,
  onChange,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A8]"
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search label, provider, tags, host alias…"
        aria-label="Search credentials by metadata"
        className="input-hardware h-11 pl-9 pr-11 text-sm sm:h-9 sm:pr-9"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-0.5 top-1/2 flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center rounded-md text-[#94A0B4] hover:text-[#F3F5F8] sm:right-1 sm:min-h-7 sm:min-w-7"
        >
          <X aria-hidden="true" className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[#2A303C] bg-[#13161E] px-1.5 py-0.5 font-mono text-[10px] text-[#8B95A8] lg:inline-block">
          /
        </kbd>
      )}
    </div>
  );
}

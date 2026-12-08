import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Shield } from 'lucide-react';
import { ClipboardToast } from './components/ClipboardToast';
import { CredentialDetail } from './components/CredentialDetail';
import { CredentialFormModal } from './components/CredentialFormModal';
import { CredentialList } from './components/CredentialList';
import { EnvBuilderModal } from './components/EnvBuilderModal';
import { FilterPills } from './components/FilterPills';
import { HeaderBar } from './components/HeaderBar';
import { LockScreen } from './components/LockScreen';
import { OnboardingScreen } from './components/OnboardingScreen';
import { SettingsBackupModal } from './components/SettingsBackupModal';
import { useVault } from './state/VaultContext';
import type {
  ApiKeyCredential,
  CredentialItem,
  FilterCategory,
  PatCredential,
} from './types/vault';
import {
  computeFilterCounts,
  matchesFilterCategory,
  matchesSafeSearch,
  sortCredentials,
} from './utils/search';

export function App() {
  const { status, vault, clipboardState, lockNow, upsertCredential, deleteCredential } =
    useVault();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const pushedMobileHistoryRef = useRef(false);

  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    editing: CredentialItem | null;
  }>({ open: false, editing: null });
  const [envBuilderOpen, setEnvBuilderOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Clear ephemeral UI state whenever the vault locks
  useEffect(() => {
    if (status !== 'unlocked') {
      setSearchQuery('');
      setSelectedId(null);
      setMobileDetailOpen(false);
      pushedMobileHistoryRef.current = false;
      setFormModalState({ open: false, editing: null });
      setEnvBuilderOpen(false);
      setSettingsOpen(false);
    }
  }, [status]);

  // Sync mobile detail sheet with browser/Android back gesture history
  useEffect(() => {
    const onPopState = () => {
      if (pushedMobileHistoryRef.current) {
        pushedMobileHistoryRef.current = false;
        setMobileDetailOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const allItems = vault?.items ?? [];

  const filterCounts = useMemo(() => computeFilterCounts(allItems), [allItems]);

  const visibleItems = useMemo(() => {
    const filtered = allItems.filter(
      (item) =>
        matchesFilterCategory(item, activeFilter) && matchesSafeSearch(item, searchQuery),
    );
    return sortCredentials(filtered);
  }, [allItems, activeFilter, searchQuery]);

  const selectedItem = useMemo(
    () => allItems.find((item) => item.id === selectedId) ?? null,
    [allItems, selectedId],
  );

  // Keep desktop detail pane populated with the first visible item when nothing is selected
  useEffect(() => {
    if (status !== 'unlocked') return;
    if (selectedId && !allItems.some((item) => item.id === selectedId)) {
      setSelectedId(visibleItems[0]?.id ?? null);
      setMobileDetailOpen(false);
    } else if (!selectedId && visibleItems.length > 0) {
      setSelectedId(visibleItems[0].id);
    }
  }, [status, allItems, visibleItems, selectedId]);

  const envExportableItems = useMemo(
    () =>
      allItems.filter(
        (item): item is ApiKeyCredential | PatCredential =>
          item.type === 'api_key' || item.type === 'pat',
      ),
    [allItems],
  );

  const handleSelectItem = useCallback((id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(true);
    const isMobileViewport =
      typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
    if (isMobileViewport && !pushedMobileHistoryRef.current) {
      window.history.pushState({ keyrackMobileDetail: true }, '');
      pushedMobileHistoryRef.current = true;
    }
  }, []);

  const handleCloseMobileDetail = useCallback(() => {
    if (pushedMobileHistoryRef.current) {
      pushedMobileHistoryRef.current = false;
      setMobileDetailOpen(false);
      window.history.back();
      return;
    }
    setMobileDetailOpen(false);
  }, []);

  const handleSaveCredential = async (item: CredentialItem) => {
    await upsertCredential(item);
    setSelectedId(item.id);
  };

  if (status === 'loading') {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <div className="flex items-center gap-2.5 font-mono text-xs text-[#94A0B4]">
          <Shield
            aria-hidden="true"
            className="h-4 w-4 animate-pulse motion-reduce:animate-none text-sky-400"
          />
          Initializing local vault…
        </div>
      </main>
    );
  }

  if (status === 'onboarding') {
    return (
      <>
        <OnboardingScreen />
        <ClipboardToast />
      </>
    );
  }

  if (status === 'locked' || !vault) {
    return (
      <>
        <LockScreen />
        <ClipboardToast />
      </>
    );
  }

  const toastActive = clipboardState.mode !== 'idle';

  return (
    <div className="flex min-h-dvh flex-col bg-[#0A0B0E] text-[#F3F5F8]">
      <HeaderBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewCredential={() => setFormModalState({ open: true, editing: null })}
        onOpenEnvBuilder={() => setEnvBuilderOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLockNow={() => lockNow()}
        autoLockMinutes={vault.settings.autoLockMinutes}
      />

      <main
        className={`mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3.5 pt-4 sm:px-5 lg:pt-5 ${
          toastActive ? 'pb-28' : 'pb-8'
        }`}
      >
        <h1 className="sr-only">Keyrack Credential Vault</h1>

        <FilterPills
          activeFilter={activeFilter}
          onChange={setActiveFilter}
          counts={filterCounts}
        />

        {/* Desktop Master-Detail Split / Mobile Single-Column */}
        <div className="grid flex-1 items-start gap-4 lg:grid-cols-[minmax(340px,400px)_1fr]">
          {/* Inventory List */}
          <section
            aria-label="Credentials"
            className={mobileDetailOpen ? 'hidden lg:block' : 'block'}
          >
            <CredentialList
              items={visibleItems}
              totalCount={allItems.length}
              selectedId={selectedId}
              onSelect={handleSelectItem}
              onCreateNew={() => setFormModalState({ open: true, editing: null })}
            />
          </section>

          {/* Detail Inspector */}
          <section
            aria-label="Credential inspector"
            className={mobileDetailOpen ? 'block' : 'hidden lg:block'}
          >
            <CredentialDetail
              item={selectedItem}
              onEdit={(item) => setFormModalState({ open: true, editing: item })}
              onDelete={deleteCredential}
              onCloseMobile={handleCloseMobileDetail}
            />
          </section>
        </div>
      </main>

      {formModalState.open && (
        <CredentialFormModal
          initialItem={formModalState.editing}
          onSave={handleSaveCredential}
          onClose={() => setFormModalState({ open: false, editing: null })}
        />
      )}

      {envBuilderOpen && (
        <EnvBuilderModal
          items={envExportableItems}
          onClose={() => setEnvBuilderOpen(false)}
        />
      )}

      {settingsOpen && <SettingsBackupModal onClose={() => setSettingsOpen(false)} />}

      <ClipboardToast />
    </div>
  );
}

export default App;

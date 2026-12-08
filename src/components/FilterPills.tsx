import type { FilterCategory } from '../types/vault';
import type { FilterCounts } from '../utils/search';

interface FilterPillsProps {
  activeFilter: FilterCategory;
  onChange: (filter: FilterCategory) => void;
  counts: FilterCounts;
}

const PILLS: Array<{
  id: FilterCategory;
  label: string;
  tone?: 'warning' | 'danger';
}> = [
  { id: 'all', label: 'All' },
  { id: 'expiring', label: 'Expiring < 14d', tone: 'warning' },
  { id: 'expired', label: 'Expired', tone: 'danger' },
  { id: 'api_key', label: 'API Keys' },
  { id: 'pat', label: 'PATs' },
  { id: 'ssh_key', label: 'SSH' },
];

export function FilterPills({ activeFilter, onChange, counts }: FilterPillsProps) {
  return (
    <nav
      aria-label="Credential filters"
      className="no-scrollbar flex items-center gap-2 overflow-x-auto py-0.5"
    >
      {PILLS.map((pill) => {
        const count = counts[pill.id];
        const isActive = activeFilter === pill.id;

        let pillStyle =
          'border-[#222731] bg-[#111318] text-[#A3AEBF] hover:border-[#343B49] hover:text-[#F3F5F8]';
        let badgeStyle = 'bg-[#1A1E27] text-[#94A0B4]';

        if (isActive) {
          pillStyle = 'border-sky-400/50 bg-sky-400/12 text-[#F3F5F8]';
          badgeStyle = 'bg-sky-400/20 text-sky-200';
        } else if (pill.tone === 'danger' && count > 0) {
          pillStyle = 'border-red-500/35 bg-red-500/10 text-red-200 hover:border-red-500/55';
          badgeStyle = 'bg-red-500/25 text-red-200';
        } else if (pill.tone === 'warning' && count > 0) {
          pillStyle = 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:border-amber-500/55';
          badgeStyle = 'bg-amber-500/25 text-amber-200';
        }

        return (
          <button
            key={pill.id}
            type="button"
            id={`filter-pill-${pill.id}`}
            onClick={() => onChange(pill.id)}
            aria-pressed={isActive}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-8 ${pillStyle}`}
          >
            <span>{pill.label}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${badgeStyle}`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

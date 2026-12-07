export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2A303C] bg-[#14171F] shadow-inner">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <circle cx="11.5" cy="16" r="4.5" stroke="#38BDF8" strokeWidth="2.2" />
          <circle cx="11.5" cy="16" r="1.2" fill="#E2E8F0" />
          <path d="M16 16H26" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M21.5 16V20" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M25 16V18.8" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <span className="font-semibold tracking-tight text-[#F3F5F8] text-[15px]">
            Keyrack
          </span>
          <span className="ml-1.5 rounded bg-[#181C24] border border-[#252A34] px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-[#8C96A8]">
            V1
          </span>
        </div>
      )}
    </div>
  );
}

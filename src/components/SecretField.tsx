import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { useVault } from '../state/VaultContext';

interface SecretFieldProps {
  id: string;
  label: string;
  value: string;
  multiline?: boolean;
  isSecret?: boolean;
}

export function SecretField({
  id,
  label,
  value,
  multiline = false,
  isSecret = true,
}: SecretFieldProps) {
  const { copySecret, copyPlain } = useVault();
  const [revealed, setRevealed] = useState(!isSecret);
  const [justCopied, setJustCopied] = useState(false);

  // Reset reveal state whenever the inspected field value changes
  useEffect(() => {
    setRevealed(!isSecret);
  }, [value, isSecret]);

  const handleCopy = async () => {
    if (isSecret) {
      await copySecret(value, label);
    } else {
      await copyPlain(value, label);
    }
    setJustCopied(true);
    window.setTimeout(() => setJustCopied(false), 1400);
  };

  const maskedPreview = multiline
    ? '••••••••••••••••••••••••••••••••\n••••••••••••••••••••••••••••••••\n••••••••••••••••••••••••'
    : '••••••••••••••••••••••••••••••••';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#8C96A8]">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          {isSecret && (
            <button
              type="button"
              id={`${id}-toggle-btn`}
              onClick={() => setRevealed((v) => !v)}
              className="btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px]"
              aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`}
            >
              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{revealed ? 'Hide' : 'Reveal'}</span>
            </button>
          )}
          <button
            type="button"
            id={`${id}-copy-btn`}
            onClick={() => void handleCopy()}
            className="btn-secondary inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px]"
          >
            {justCopied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-sky-400" />
            )}
            <span>{justCopied ? 'Copied' : isSecret ? 'Safe Copy' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div
        id={`${id}-value`}
        className={`surface-recessed rounded-lg px-3 py-2.5 font-mono text-xs leading-relaxed ${
          multiline ? 'max-h-44 overflow-auto whitespace-pre-wrap break-all' : 'overflow-x-auto whitespace-nowrap'
        } ${revealed ? 'text-[#E5EAF2]' : 'select-none tracking-widest text-[#636D82]'}`}
      >
        {revealed ? value : maskedPreview}
      </div>
    </div>
  );
}

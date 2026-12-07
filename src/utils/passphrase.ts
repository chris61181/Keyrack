export interface PassphraseStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Empty' | 'Weak' | 'Fair' | 'Strong' | 'Hardened';
  hint: string;
}

export function evaluatePassphraseStrength(passphrase: string): PassphraseStrength {
  if (!passphrase) {
    return {
      score: 0,
      label: 'Empty',
      hint: 'Use at least 12 characters with mixed case, numbers, or a multi-word passphrase.',
    };
  }

  const len = passphrase.length;
  const hasLower = /[a-z]/.test(passphrase);
  const hasUpper = /[A-Z]/.test(passphrase);
  const hasDigit = /\d/.test(passphrase);
  const hasSymbol = /[^a-zA-Z0-9]/.test(passphrase);
  const uniqueChars = new Set(passphrase).size;
  const charClasses = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  let points = 0;
  if (len >= 10) points += 1;
  if (len >= 14) points += 1;
  if (len >= 20) points += 1;
  if (charClasses >= 3) points += 1;
  if (uniqueChars >= 10 && len >= 12) points += 1;

  if (len < 8 || uniqueChars < 5) {
    return {
      score: 1,
      label: 'Weak',
      hint: 'Too short. Aim for 12+ characters or 4+ random words.',
    };
  }
  if (points <= 2) {
    return {
      score: 2,
      label: 'Fair',
      hint: 'Add more length or mix uppercase, numbers, and symbols.',
    };
  }
  if (points <= 4) {
    return {
      score: 3,
      label: 'Strong',
      hint: 'Good resistance against offline PBKDF2-SHA256 cracking.',
    };
  }
  return {
    score: 4,
    label: 'Hardened',
    hint: 'High-entropy master passphrase.',
  };
}

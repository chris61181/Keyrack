# Keyrack

Zero-server, local-first Progressive Web App (PWA) for managing personal **API Keys**, **Personal Access Tokens (PATs)**, and **SSH Keypairs**.

## Security & Architecture
- **Native Web Crypto Only:** Uses `window.crypto.subtle` exclusively — `PBKDF2-SHA256` (600,000 iterations, 16-byte random salt) deriving a 256-bit `AES-256-GCM` key with a fresh 12-byte IV on every save and AAD binding on envelope metadata.
- **Zero External Network Calls:** All icons (`lucide-react`) and fonts (`Inter` + `JetBrains Mono`) are bundled locally. Production builds enforce a strict `Content-Security-Policy` including `connect-src 'none'`.
- **Encrypted IndexedDB Only:** Persists only the encrypted v1 envelope `{ version, kdf, iv, ciphertext }` in IndexedDB (`keyrack-db`). Never writes secrets, passphrases, or keys to `localStorage` or `sessionStorage`.
- **Optional Biometric Quick-Unlock:** Supports WebAuthn PRF (Android Pixel fingerprint / Windows Hello) to wrap/unwrap the vault key locally, falling back gracefully to Master Passphrase when unavailable.
- **Session & Clipboard Hygiene:** Volatile in-memory state only, manual **Lock Now**, configurable idle auto-lock (default 5 min, resilient across mobile tab suspension), masked secrets with eye-toggle reveal, and 30-second clipboard auto-clear with **Clear Now**.

## Features
- **3 Typed Credential Schemas:** API Keys (`api_key`), Access Tokens / PATs (`pat` with prominent expiration), and SSH Keypairs (`ssh_key` with local SHA-256 fingerprint computation).
- **Safe Search & Expiration Dashboard:** Instant search across `label`, `provider`, `tags`, and `hostAlias` (never indexing secret values), filter pills (`All`, `Expiring < 14d`, `Expired`, `API Keys`, `PATs`, `SSH`), urgency badges, and one-click `.ics` expiration calendar reminders.
- **Clean Export Generators:**
  - Multi-select `.env` snippet builder
  - SSH quick-actions (`.pub`, `ssh user@host -p port`, formatted `~/.ssh/config` host block)
  - Portable encrypted backup export (`keyrack-YYYY-MM-DD.enc.json`) and verified Merge / Replace import

## Development
```bash
npm install
npm run dev        # Local development server
npm run typecheck  # TypeScript strict check
npm test           # Vitest unit tests
npm run build      # Production build (base: /Keyrack/)
npm run preview    # Preview production bundle locally
```

## GitHub Pages Deployment
Pushing to `main` runs `.github/workflows/deploy.yml`, which typechecks, tests, builds `dist/`, and deploys to GitHub Pages under `/Keyrack/`. Ensure **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions**.

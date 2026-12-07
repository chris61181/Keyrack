export type CredentialType = 'api_key' | 'pat' | 'ssh_key';
export type Environment = 'prod' | 'dev' | 'personal';

export interface BaseCredential {
  id: string;
  type: CredentialType;
  label: string;
  provider: string;
  environment: Environment;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  /** Optional ISO date string (YYYY-MM-DD). Required in UI for PATs. */
  expiresAt?: string;
  notes: string;
}

export interface ApiKeyCredential extends BaseCredential {
  type: 'api_key';
  apiKey: string;
  apiSecret?: string;
  envVarName: string;
  projectOrAccount: string;
}

export interface PatCredential extends BaseCredential {
  type: 'pat';
  token: string;
  scopes: string;
  targetRepos: string;
  expiresAt: string;
}

export interface SshKeyCredential extends BaseCredential {
  type: 'ssh_key';
  publicKey: string;
  privateKey: string;
  passphrase?: string;
  fingerprint: string;
  hostAlias: string;
  hostAddress: string;
  username: string;
  port: number;
}

export type CredentialItem = ApiKeyCredential | PatCredential | SshKeyCredential;

export interface VaultSettings {
  /** Idle auto-lock timeout in minutes (0 = manual only, default = 5) */
  autoLockMinutes: number;
}

export interface VaultPayload {
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  settings: VaultSettings;
  items: CredentialItem[];
}

export type FilterCategory =
  | 'all'
  | 'expiring'
  | 'expired'
  | 'api_key'
  | 'pat'
  | 'ssh_key';

export type ExpirationStatus = 'none' | 'healthy' | 'expiring' | 'expired';

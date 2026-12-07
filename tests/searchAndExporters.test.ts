import { describe, expect, it } from 'vitest';
import type {
  ApiKeyCredential,
  CredentialItem,
  PatCredential,
  SshKeyCredential,
} from '../src/types/vault';
import {
  buildEnvSnippet,
  buildExpirationIcs,
  buildSshCommand,
  buildSshConfigBlock,
  mergeCredentialItems,
} from '../src/utils/exporters';
import {
  computeFilterCounts,
  getExpirationStatus,
  matchesSafeSearch,
} from '../src/utils/search';

const dummyApiKey: ApiKeyCredential = {
  id: 'id-api',
  type: 'api_key',
  label: 'Gemini Dev Key',
  provider: 'Google AI',
  environment: 'dev',
  tags: ['ai', 'llm'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
  expiresAt: '2026-12-15',
  notes: 'Dummy API key',
  apiKey: 'DUMMY-SECRET-API-VALUE-999',
  apiSecret: '-----BEGIN RSA PRIVATE KEY-----\nDUMMYLINE\n-----END RSA PRIVATE KEY-----',
  envVarName: 'GEMINI_API_KEY',
  projectOrAccount: 'sandbox-01',
};

const dummyPat: PatCredential = {
  id: 'id-pat',
  type: 'pat',
  label: 'GitHub Deploy PAT',
  provider: 'GitHub',
  environment: 'prod',
  tags: ['ci', 'git'],
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-02',
  notes: 'Dummy expired PAT',
  token: 'ghp_DUMMYSECRETTOKENVALUE777',
  scopes: 'repo, workflow',
  targetRepos: 'chris61181/Keyrack',
};

const dummySsh: SshKeyCredential = {
  id: 'id-ssh',
  type: 'ssh_key',
  label: 'Homelab Box',
  provider: 'Homelab',
  environment: 'personal',
  tags: ['linux', 'lan'],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-12-04T00:00:00.000Z',
  expiresAt: '2027-06-01',
  notes: 'Dummy SSH keypair',
  publicKey: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDUMMYPUBLICKEYBLOB dummy@homelab',
  privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----\nDUMMYPRIVSECRET888\n-----END OPENSSH PRIVATE KEY-----',
  passphrase: 'DUMMY-SSH-PASSPHRASE-555',
  fingerprint: 'SHA256:dummyfingerprint',
  hostAlias: 'your-mom',
  hostAddress: '192.168.1.42',
  username: 'admin',
  port: 2222,
};

describe('Safe search & expiration classification', () => {
  const fixedNow = new Date(2026, 11, 6); // 2026-12-06 local

  it('matches label, provider, tags, and hostAlias only — never secret values', () => {
    expect(matchesSafeSearch(dummyApiKey, 'gemini google')).toBe(true);
    expect(matchesSafeSearch(dummyApiKey, 'llm')).toBe(true);
    expect(matchesSafeSearch(dummySsh, 'your-mom')).toBe(true);

    // Raw secret substrings must NEVER match search
    expect(matchesSafeSearch(dummyApiKey, 'DUMMY-SECRET-API-VALUE-999')).toBe(false);
    expect(matchesSafeSearch(dummyApiKey, 'DUMMYLINE')).toBe(false);
    expect(matchesSafeSearch(dummyPat, 'ghp_DUMMYSECRETTOKENVALUE777')).toBe(false);
    expect(matchesSafeSearch(dummySsh, 'DUMMYPRIVSECRET888')).toBe(false);
    expect(matchesSafeSearch(dummySsh, 'DUMMY-SSH-PASSPHRASE-555')).toBe(false);
  });

  it('classifies expired, expiring (<14d), and healthy items accurately', () => {
    expect(getExpirationStatus(dummyPat.expiresAt, fixedNow)).toBe('expired');
    expect(getExpirationStatus(dummyApiKey.expiresAt, fixedNow)).toBe('expiring');
    expect(getExpirationStatus(dummySsh.expiresAt, fixedNow)).toBe('healthy');
    expect(getExpirationStatus(undefined, fixedNow)).toBe('none');

    const counts = computeFilterCounts([dummyApiKey, dummyPat, dummySsh], fixedNow);
    expect(counts).toEqual({
      all: 3,
      expiring: 1,
      expired: 1,
      api_key: 1,
      pat: 1,
      ssh_key: 1,
    });
  });
});

describe('Export generators & backup merge', () => {
  it('generates clean .env snippets with safe quoting for multiline secrets', () => {
    const snippet = buildEnvSnippet([
      { item: dummyApiKey, varName: 'GEMINI_API_KEY', includeApiSecret: true },
      { item: dummyPat, varName: 'GITHUB_DEPLOY_PAT' },
    ]);

    expect(snippet).toContain('GEMINI_API_KEY=DUMMY-SECRET-API-VALUE-999');
    expect(snippet).toContain(
      'GEMINI_API_KEY_SECRET="-----BEGIN RSA PRIVATE KEY-----\\nDUMMYLINE\\n-----END RSA PRIVATE KEY-----"',
    );
    expect(snippet).toContain('GITHUB_DEPLOY_PAT=ghp_DUMMYSECRETTOKENVALUE777');
  });

  it('generates SSH command and ~/.ssh/config host block', () => {
    expect(buildSshCommand(dummySsh)).toBe('ssh admin@192.168.1.42 -p 2222');

    const cfg = buildSshConfigBlock(dummySsh);
    expect(cfg).toContain('Host your-mom');
    expect(cfg).toContain('  HostName 192.168.1.42');
    expect(cfg).toContain('  User admin');
    expect(cfg).toContain('  Port 2222');
    expect(cfg).toContain('  IdentityFile ~/.ssh/your-mom');
  });

  it('generates RFC 5545 .ics calendar reminder with zero secret values', () => {
    const ics = buildExpirationIcs(dummyPat, new Date('2026-12-06T00:00:00.000Z'));
    expect(ics).not.toBeNull();
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261202');
    expect(ics).toContain('TRIGGER:-P7D');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).not.toContain('ghp_DUMMYSECRETTOKENVALUE777');
  });

  it('merges imported backups by ID using newest updatedAt', () => {
    const newerApi: CredentialItem = {
      ...dummyApiKey,
      label: 'Gemini Dev Key Updated',
      updatedAt: '2026-12-06T12:00:00.000Z',
    };
    const result = mergeCredentialItems([dummyApiKey, dummyPat], [newerApi, dummySsh]);
    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.merged).toHaveLength(3);
    expect(result.merged.find((i) => i.id === 'id-api')?.label).toBe('Gemini Dev Key Updated');
  });
});

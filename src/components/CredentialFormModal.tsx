import { useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Save,
  Shield,
  Terminal,
  X,
} from 'lucide-react';
import { computeSshFingerprint } from '../crypto/sshFingerprint';
import type {
  CredentialItem,
  CredentialType,
  Environment,
} from '../types/vault';

interface CredentialFormModalProps {
  initialItem: CredentialItem | null;
  onSave: (item: CredentialItem) => Promise<void>;
  onClose: () => void;
}

export function CredentialFormModal({
  initialItem,
  onSave,
  onClose,
}: CredentialFormModalProps) {
  const isEditing = initialItem !== null;

  const [type, setType] = useState<CredentialType>(initialItem?.type ?? 'api_key');
  const [label, setLabel] = useState(initialItem?.label ?? '');
  const [provider, setProvider] = useState(initialItem?.provider ?? '');
  const [environment, setEnvironment] = useState<Environment>(
    initialItem?.environment ?? 'dev',
  );
  const [tagsRaw, setTagsRaw] = useState(initialItem?.tags.join(', ') ?? '');
  const [expiresAt, setExpiresAt] = useState(initialItem?.expiresAt?.slice(0, 10) ?? '');
  const [notes, setNotes] = useState(initialItem?.notes ?? '');

  // API Key fields
  const [apiKey, setApiKey] = useState(
    initialItem?.type === 'api_key' ? initialItem.apiKey : '',
  );
  const [apiSecret, setApiSecret] = useState(
    initialItem?.type === 'api_key' ? (initialItem.apiSecret ?? '') : '',
  );
  const [envVarName, setEnvVarName] = useState(
    initialItem?.type === 'api_key' ? initialItem.envVarName : '',
  );
  const [projectOrAccount, setProjectOrAccount] = useState(
    initialItem?.type === 'api_key' ? initialItem.projectOrAccount : '',
  );

  // PAT fields
  const [token, setToken] = useState(initialItem?.type === 'pat' ? initialItem.token : '');
  const [scopes, setScopes] = useState(initialItem?.type === 'pat' ? initialItem.scopes : '');
  const [targetRepos, setTargetRepos] = useState(
    initialItem?.type === 'pat' ? initialItem.targetRepos : '',
  );

  // SSH fields
  const [publicKey, setPublicKey] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.publicKey : '',
  );
  const [privateKey, setPrivateKey] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.privateKey : '',
  );
  const [passphrase, setPassphrase] = useState(
    initialItem?.type === 'ssh_key' ? (initialItem.passphrase ?? '') : '',
  );
  const [fingerprint, setFingerprint] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.fingerprint : '',
  );
  const [hostAlias, setHostAlias] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.hostAlias : '',
  );
  const [hostAddress, setHostAddress] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.hostAddress : '',
  );
  const [username, setUsername] = useState(
    initialItem?.type === 'ssh_key' ? initialItem.username : '',
  );
  const [port, setPort] = useState(
    initialItem?.type === 'ssh_key' ? String(initialItem.port || 22) : '22',
  );

  const [showSecrets, setShowSecrets] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleComputeFingerprint = async () => {
    const fp = await computeSshFingerprint(publicKey);
    if (fp) {
      setFingerprint(fp);
      setError(null);
    } else {
      setError('Could not compute fingerprint. Paste a valid OpenSSH public key (e.g. ssh-ed25519 AAAA...).');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!label.trim()) {
      setError('Label is required.');
      return;
    }

    const now = new Date().toISOString();
    const id = initialItem?.id ?? crypto.randomUUID();
    const createdAt = initialItem?.createdAt ?? now;
    const tags = Array.from(
      new Set(
        tagsRaw
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean),
      ),
    );

    let item: CredentialItem;

    if (type === 'api_key') {
      if (!apiKey.trim()) {
        setError('API Key value is required.');
        return;
      }
      item = {
        id,
        type: 'api_key',
        label: label.trim(),
        provider: provider.trim(),
        environment,
        tags,
        createdAt,
        updatedAt: now,
        expiresAt: expiresAt || undefined,
        notes: notes.trim(),
        apiKey: apiKey.trim(),
        apiSecret: apiSecret.trim() || undefined,
        envVarName: envVarName.trim(),
        projectOrAccount: projectOrAccount.trim(),
      };
    } else if (type === 'pat') {
      if (!token.trim()) {
        setError('Access token value is required.');
        return;
      }
      if (!expiresAt) {
        setError('Expiration date is required for Access Tokens / PATs.');
        return;
      }
      item = {
        id,
        type: 'pat',
        label: label.trim(),
        provider: provider.trim(),
        environment,
        tags,
        createdAt,
        updatedAt: now,
        expiresAt,
        notes: notes.trim(),
        token: token.trim(),
        scopes: scopes.trim(),
        targetRepos: targetRepos.trim(),
      };
    } else {
      if (!privateKey.trim()) {
        setError('SSH Private Key is required.');
        return;
      }
      const parsedPort = Number.parseInt(port, 10);
      if (Number.isNaN(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        setError('SSH port must be a valid number between 1 and 65535.');
        return;
      }
      const resolvedFingerprint =
        fingerprint.trim() || (await computeSshFingerprint(publicKey)) || '';

      item = {
        id,
        type: 'ssh_key',
        label: label.trim(),
        provider: provider.trim(),
        environment,
        tags,
        createdAt,
        updatedAt: now,
        expiresAt: expiresAt || undefined,
        notes: notes.trim(),
        publicKey: publicKey.trim(),
        privateKey: privateKey.trim(),
        passphrase: passphrase.trim() || undefined,
        fingerprint: resolvedFingerprint,
        hostAlias: hostAlias.trim(),
        hostAddress: hostAddress.trim(),
        username: username.trim(),
        port: parsedPort,
      };
    }

    setBusy(true);
    try {
      await onSave(item);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save credential.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credential-form-title"
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-panel flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#20252F] px-5 py-4">
          <h2 id="credential-form-title" className="text-base font-semibold text-[#F3F5F8]">
            {isEditing ? 'Edit Credential' : 'New Credential'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#8C96A8] hover:bg-[#1A1E27] hover:text-[#F3F5F8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Type Switcher */}
          {!isEditing && (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#222731] bg-[#0C0E13] p-1">
              {(
                [
                  { id: 'api_key', label: 'API Key', icon: KeyRound },
                  { id: 'pat', label: 'PAT / Token', icon: Shield },
                  { id: 'ssh_key', label: 'SSH Keypair', icon: Terminal },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = type === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    id={`cred-type-${option.id}`}
                    onClick={() => setType(option.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#1A1F2B] text-[#F3F5F8] shadow-sm'
                        : 'text-[#8C96A8] hover:text-[#CBD5E1]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-sky-400" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Shared Base Metadata */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Label *" htmlFor="cred-label">
              <input
                id="cred-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={
                  type === 'api_key'
                    ? 'Gemini Production Key'
                    : type === 'pat'
                      ? 'GitHub Release Bot PAT'
                      : 'Homelab Server SSH'
                }
                className="input-hardware px-3 py-2 text-sm"
                required
              />
            </Field>

            <Field label="Provider" htmlFor="cred-provider">
              <input
                id="cred-provider"
                type="text"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder={
                  type === 'api_key'
                    ? 'Google AI / OpenAI / AWS'
                    : type === 'pat'
                      ? 'GitHub / GitLab'
                      : 'Homelab / DigitalOcean'
                }
                className="input-hardware px-3 py-2 text-sm"
              />
            </Field>

            <Field label="Environment" htmlFor="cred-env">
              <select
                id="cred-env"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as Environment)}
                className="input-hardware px-3 py-2 text-sm"
              >
                <option value="prod">Production (prod)</option>
                <option value="dev">Development (dev)</option>
                <option value="personal">Personal</option>
              </select>
            </Field>

            <Field
              label={type === 'pat' ? 'Expires On * (Required for PAT)' : 'Expires On (Optional)'}
              htmlFor="cred-expires"
            >
              <input
                id="cred-expires"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                required={type === 'pat'}
                className={`input-hardware px-3 py-2 font-mono text-sm ${
                  type === 'pat' && !expiresAt ? 'border-amber-500/50' : ''
                }`}
              />
            </Field>
          </div>

          <Field label="Tags (comma-separated)" htmlFor="cred-tags">
            <input
              id="cred-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="ai, automation, infra"
              className="input-hardware px-3 py-2 font-mono text-xs"
            />
          </Field>

          {/* Type-specific Fields */}
          <div className="space-y-4 border-t border-[#20252F] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                {type === 'api_key'
                  ? 'API Key Details'
                  : type === 'pat'
                    ? 'Access Token Details'
                    : 'SSH Keypair & Host Details'}
              </span>
              <button
                type="button"
                onClick={() => setShowSecrets((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] text-[#8C96A8] hover:text-[#F3F5F8]"
              >
                {showSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showSecrets ? 'Mask inputs' : 'Show secret inputs'}
              </button>
            </div>

            {type === 'api_key' && (
              <>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Env Var Name" htmlFor="cred-env-var">
                    <input
                      id="cred-env-var"
                      type="text"
                      value={envVarName}
                      onChange={(e) => setEnvVarName(e.target.value)}
                      placeholder="GEMINI_API_KEY"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                  <Field label="Project / Account" htmlFor="cred-project">
                    <input
                      id="cred-project"
                      type="text"
                      value={projectOrAccount}
                      onChange={(e) => setProjectOrAccount(e.target.value)}
                      placeholder="personal-gcp-project"
                      className="input-hardware px-3 py-2 text-sm"
                    />
                  </Field>
                </div>

                <Field label="API Key *" htmlFor="cred-api-key">
                  <input
                    id="cred-api-key"
                    type={showSecrets ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Paste API key"
                    className="input-hardware px-3 py-2 font-mono text-xs"
                    required
                  />
                </Field>

                <Field label="API Secret / RSA PEM Block (Optional)" htmlFor="cred-api-secret">
                  <textarea
                    id="cred-api-secret"
                    rows={3}
                    value={apiSecret}
                    onChange={(e) => setApiSecret(e.target.value)}
                    placeholder="Optional client secret or PEM private block"
                    className="input-hardware px-3 py-2 font-mono text-xs"
                  />
                </Field>
              </>
            )}

            {type === 'pat' && (
              <>
                <Field label="Token *" htmlFor="cred-pat-token">
                  <input
                    id="cred-pat-token"
                    type={showSecrets ? 'text' : 'password'}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="ghp_... or github_pat_..."
                    className="input-hardware px-3 py-2 font-mono text-xs"
                    required
                  />
                </Field>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Scopes" htmlFor="cred-pat-scopes">
                    <input
                      id="cred-pat-scopes"
                      type="text"
                      value={scopes}
                      onChange={(e) => setScopes(e.target.value)}
                      placeholder="repo, workflow, read:packages"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>

                  <Field label="Target Repositories" htmlFor="cred-pat-repos">
                    <input
                      id="cred-pat-repos"
                      type="text"
                      value={targetRepos}
                      onChange={(e) => setTargetRepos(e.target.value)}
                      placeholder="chris61181/Keyrack"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                </div>
              </>
            )}

            {type === 'ssh_key' && (
              <>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Host Alias" htmlFor="cred-ssh-alias">
                    <input
                      id="cred-ssh-alias"
                      type="text"
                      value={hostAlias}
                      onChange={(e) => setHostAlias(e.target.value)}
                      placeholder="your-mom"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                  <Field label="Host Address / IP" htmlFor="cred-ssh-host">
                    <input
                      id="cred-ssh-host"
                      type="text"
                      value={hostAddress}
                      onChange={(e) => setHostAddress(e.target.value)}
                      placeholder="192.168.1.50 or box.example.internal"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                  <Field label="Username" htmlFor="cred-ssh-user">
                    <input
                      id="cred-ssh-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="ubuntu"
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                  <Field label="Port" htmlFor="cred-ssh-port">
                    <input
                      id="cred-ssh-port"
                      type="number"
                      min={1}
                      max={65535}
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      className="input-hardware px-3 py-2 font-mono text-xs"
                    />
                  </Field>
                </div>

                <Field label="Public Key (.pub)" htmlFor="cred-ssh-pub">
                  <textarea
                    id="cred-ssh-pub"
                    rows={2}
                    value={publicKey}
                    onChange={(e) => setPublicKey(e.target.value)}
                    placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... user@host"
                    className="input-hardware px-3 py-2 font-mono text-xs"
                  />
                </Field>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cred-ssh-fp"
                      className="block text-xs font-medium text-[#CBD5E1]"
                    >
                      Fingerprint
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleComputeFingerprint()}
                      disabled={!publicKey.trim()}
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 disabled:opacity-40"
                    >
                      <Fingerprint className="h-3.5 w-3.5" />
                      Compute SHA256 from .pub
                    </button>
                  </div>
                  <input
                    id="cred-ssh-fp"
                    type="text"
                    value={fingerprint}
                    onChange={(e) => setFingerprint(e.target.value)}
                    placeholder="SHA256:..."
                    className="input-hardware px-3 py-2 font-mono text-xs"
                  />
                </div>

                <Field label="Private Key *" htmlFor="cred-ssh-priv">
                  <textarea
                    id="cred-ssh-priv"
                    rows={4}
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                    className="input-hardware px-3 py-2 font-mono text-xs"
                    required
                  />
                </Field>

                <Field label="Key Passphrase (Optional)" htmlFor="cred-ssh-passphrase">
                  <input
                    id="cred-ssh-passphrase"
                    type={showSecrets ? 'text' : 'password'}
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Optional SSH key passphrase"
                    className="input-hardware px-3 py-2 font-mono text-xs"
                  />
                </Field>
              </>
            )}
          </div>

          <Field label="Notes" htmlFor="cred-notes">
            <textarea
              id="cred-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Rotation procedure, console URL, or usage context…"
              className="input-hardware px-3 py-2 text-xs"
            />
          </Field>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#20252F] pt-4 pb-safe sm:pb-0">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary rounded-lg px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              id="save-credential-submit"
              disabled={busy}
              className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              {busy ? 'Encrypting…' : isEditing ? 'Save Changes' : 'Save Encrypted'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-medium text-[#CBD5E1]">
        {label}
      </label>
      {children}
    </div>
  );
}

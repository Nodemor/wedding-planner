import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/** Encrypts values before they go into the database, so a database copy alone gives nothing away. */
export interface Vault {
  /** `label` is bound to the value: a sealed value moved to another row no longer opens. */
  seal(label: string, plain: string): string;
  /** Null when the value was sealed with another key or changed. */
  open(label: string, sealed: string): string | null;
}

/** AES-256-GCM with a key derived from the server's secret. Each purpose gets its own key. */
export function createVault(secret: string, purpose: string): Vault {
  const key = Buffer.from(hkdfSync('sha256', secret, 'wedding-platform', purpose, 32));
  return {
    seal(label, plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(label));
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`;
    },
    open(label, sealed) {
      try {
        const [version, data] = sealed.split('.');
        if (version !== 'v1' || !data) return null;
        const raw = Buffer.from(data, 'base64url');
        const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 })
          .setAAD(Buffer.from(label))
          .setAuthTag(raw.subarray(12, 28));
        return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}

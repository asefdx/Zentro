import { BCRYPT_ROUNDS } from '../auth/auth.constants.js';

export { BCRYPT_ROUNDS };

export const MIN_ADMIN_PASSWORD_LENGTH = 12;
/** bcrypt only reads the first 72 BYTES of a password, so longer ones are refused instead of silently cut. */
export const MAX_PASSWORD_BYTES = 72;

export interface AdminInput {
  email: string;
  name: string;
  password: string;
  /** Allow turning an EXISTING account into an admin (its password is never changed). */
  promote: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Reads and validates the inputs of `npm run admin:create` from environment variables.
 * Throws an Error with a plain message; the message never contains the password.
 */
export function readAdminInput(env: Record<string, string | undefined>): AdminInput {
  const email = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const name = (env.ADMIN_NAME ?? 'ZENTRO Admin').trim();
  const password = env.ADMIN_PASSWORD ?? '';

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
  if (name.length < 2 || name.length > 100) {
    throw new Error('ADMIN_NAME must be 2 to 100 characters.');
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters long.`,
    );
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new Error(
      `ADMIN_PASSWORD must be at most ${MAX_PASSWORD_BYTES} bytes (bcrypt ignores the rest). Use plain letters, digits and symbols.`,
    );
  }
  const lower = password.toLowerCase();
  if (lower === email || lower === email.split('@')[0] || /^(.)\1+$/.test(password)) {
    throw new Error('ADMIN_PASSWORD is too easy to guess (the email, or one repeated character). Choose a long random one.');
  }

  return { email, name, password, promote: env.ADMIN_PROMOTE === 'true' };
}

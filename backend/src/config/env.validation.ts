const JWT_SECRET_PLACEHOLDERS = new Set(['', 'change-me', 'changeme', 'secret']);
const MIN_JWT_SECRET_LENGTH = 32;
const SAME_SITE_VALUES = ['lax', 'strict', 'none'];

const asString = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : fallback;

/**
 * TRUST_PROXY: how many reverse proxies sit in front of the API ("1" on most hosts).
 * Unset, "0" or "false" = none (the default, safe for local development).
 */
export function parseTrustProxy(value: unknown): number | false {
  if (value === undefined || value === '' || value === 'false' || value === '0') {
    return false;
  }
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
    throw new Error('TRUST_PROXY must be a whole number from 1 to 5, or unset for no proxy.');
  }
  return hops;
}

/**
 * Validates the environment at startup (used by ConfigModule).
 * The app refuses to start when JWT_SECRET is missing, a placeholder or too
 * short, so tokens can never be signed with a guessable key.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const secret = asString(config.JWT_SECRET, '').trim();
  if (JWT_SECRET_PLACEHOLDERS.has(secret.toLowerCase())) {
    throw new Error(
      'JWT_SECRET is missing or still a placeholder. Set a long random value in backend/.env ' +
        '(for example: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))").',
    );
  }
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`,
    );
  }

  const expiresIn = asString(config.JWT_EXPIRES_IN, '7d');
  if (!/^\d+(s|m|h|d)?$/.test(expiresIn)) {
    throw new Error(
      'JWT_EXPIRES_IN must look like "900", "15m", "12h" or "7d".',
    );
  }

  const sameSite = asString(config.COOKIE_SAME_SITE, 'lax').toLowerCase();
  if (!SAME_SITE_VALUES.includes(sameSite)) {
    throw new Error('COOKIE_SAME_SITE must be one of: lax, strict, none.');
  }

  parseTrustProxy(config.TRUST_PROXY);

  // In production a forgotten variable would otherwise only show up later as 500 errors or as
  // browser CORS failures, so fail at startup with a message that names the variable.
  if (asString(config.NODE_ENV, '') === 'production') {
    if (asString(config.DATABASE_URL, '').trim() === '') {
      throw new Error('DATABASE_URL is required when NODE_ENV=production (the pooled Supabase connection string).');
    }
    const frontendUrl = asString(config.FRONTEND_URL, '').trim();
    try {
      const { protocol, hostname } = new URL(frontendUrl);
      // http is allowed only for a production build tried out on your own computer.
      const local = hostname === 'localhost' || hostname === '127.0.0.1';
      if (protocol !== 'https:' && !(protocol === 'http:' && local)) {
        throw new Error('not https');
      }
    } catch {
      throw new Error(
        'FRONTEND_URL is required when NODE_ENV=production and must be the exact https:// origin of the website (for example https://shop.example.com; http://localhost is allowed for a local test).',
      );
    }
  }

  return config;
}

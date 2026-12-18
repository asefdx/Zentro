import { parseTrustProxy, validateEnv } from './env.validation.js';

const GOOD_SECRET = 'a'.repeat(48);

describe('validateEnv', () => {
  it('accepts a long secret and a valid expiry', () => {
    expect(() =>
      validateEnv({ JWT_SECRET: GOOD_SECRET, JWT_EXPIRES_IN: '7d' }),
    ).not.toThrow();
  });

  it('rejects a missing JWT_SECRET', () => {
    expect(() => validateEnv({})).toThrow(/JWT_SECRET/);
  });

  it('rejects the placeholder JWT_SECRET', () => {
    expect(() => validateEnv({ JWT_SECRET: 'change-me' })).toThrow(/placeholder/);
  });

  it('rejects a short JWT_SECRET', () => {
    expect(() => validateEnv({ JWT_SECRET: 'too-short-secret' })).toThrow(/at least/);
  });

  it('rejects a malformed JWT_EXPIRES_IN', () => {
    expect(() =>
      validateEnv({ JWT_SECRET: GOOD_SECRET, JWT_EXPIRES_IN: 'forever' }),
    ).toThrow(/JWT_EXPIRES_IN/);
  });

  it('rejects an unknown COOKIE_SAME_SITE', () => {
    expect(() =>
      validateEnv({ JWT_SECRET: GOOD_SECRET, COOKIE_SAME_SITE: 'maybe' }),
    ).toThrow(/COOKIE_SAME_SITE/);
  });
});

describe('TRUST_PROXY', () => {
  it.each([undefined, '', '0', 'false'])('means "no proxy" for %j', (value) => {
    expect(parseTrustProxy(value)).toBe(false);
  });

  it('accepts a number of proxies from 1 to 5', () => {
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('5')).toBe(5);
  });

  it.each(['true', '6', '-1', '1.5', 'loopback', '10.0.0.1'])(
    'rejects %j (a wrong value would let visitors fake their IP or share one rate limit)',
    (value) => {
      expect(() => parseTrustProxy(value)).toThrow(/TRUST_PROXY/);
    },
  );

  it('is checked at startup', () => {
    expect(() => validateEnv({ JWT_SECRET: GOOD_SECRET, TRUST_PROXY: 'true' })).toThrow(/TRUST_PROXY/);
    expect(() => validateEnv({ JWT_SECRET: GOOD_SECRET, TRUST_PROXY: '1' })).not.toThrow();
  });
});

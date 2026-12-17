import { validateEnv } from './env.validation.js';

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

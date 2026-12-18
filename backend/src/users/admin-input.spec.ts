import { readAdminInput } from './admin-input.js';

const GOOD = {
  ADMIN_EMAIL: 'Owner@Shop.example',
  ADMIN_PASSWORD: 'a-long-random-passphrase-1',
};

describe('readAdminInput', () => {
  it('accepts valid input, lower-cases the email and defaults the name', () => {
    expect(readAdminInput(GOOD)).toEqual({
      email: 'owner@shop.example',
      name: 'ZENTRO Admin',
      password: 'a-long-random-passphrase-1',
      promote: false,
    });
  });

  it('only promotes when ADMIN_PROMOTE is exactly "true"', () => {
    expect(readAdminInput({ ...GOOD, ADMIN_PROMOTE: 'true' }).promote).toBe(true);
    expect(readAdminInput({ ...GOOD, ADMIN_PROMOTE: 'yes' }).promote).toBe(false);
  });

  it('rejects a missing or malformed email', () => {
    expect(() => readAdminInput({ ADMIN_PASSWORD: GOOD.ADMIN_PASSWORD })).toThrow(/ADMIN_EMAIL/);
    expect(() => readAdminInput({ ...GOOD, ADMIN_EMAIL: 'not-an-email' })).toThrow(/ADMIN_EMAIL/);
  });

  it('rejects a short password', () => {
    expect(() => readAdminInput({ ...GOOD, ADMIN_PASSWORD: 'short-pass1' })).toThrow(/at least 12/);
  });

  it('rejects a password longer than 72 bytes (multi-byte characters count)', () => {
    expect(() => readAdminInput({ ...GOOD, ADMIN_PASSWORD: 'ক'.repeat(25) })).toThrow(/72 bytes/);
  });

  it('rejects the placeholder, the email and a repeated character as password', () => {
    expect(() => readAdminInput({ ...GOOD, ADMIN_PASSWORD: 'change-me' })).toThrow(/at least 12/);
    expect(() => readAdminInput({ ...GOOD, ADMIN_PASSWORD: 'a'.repeat(20) })).toThrow(/too easy/);
    expect(() =>
      readAdminInput({ ADMIN_EMAIL: 'long-owner-name@shop.example', ADMIN_PASSWORD: 'Long-Owner-Name@shop.example' }),
    ).toThrow(/too easy/);
  });

  it('never puts the password in an error message', () => {
    const secret = 'short-secret';
    try {
      readAdminInput({ ...GOOD, ADMIN_PASSWORD: secret });
    } catch (e) {
      expect(String((e as Error).message)).not.toContain(secret);
    }
  });

  it('rejects a bad name', () => {
    expect(() => readAdminInput({ ...GOOD, ADMIN_NAME: 'x' })).toThrow(/ADMIN_NAME/);
  });
});

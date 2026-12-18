import type { ConfigService } from '@nestjs/config';
import { authCookieOptions } from './auth-cookie.js';

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('authCookieOptions', () => {
  it('is always httpOnly with path / and SameSite=lax by default', () => {
    expect(authCookieOptions(config({}))).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
  });

  it('is Secure in production', () => {
    expect(authCookieOptions(config({ NODE_ENV: 'production' }))).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
  });

  it('SameSite=none forces Secure, even outside production (browsers reject it otherwise)', () => {
    expect(authCookieOptions(config({ COOKIE_SAME_SITE: 'none' }))).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });
  });

  it('accepts the setting in any letter case', () => {
    expect(authCookieOptions(config({ COOKIE_SAME_SITE: 'STRICT' })).sameSite).toBe('strict');
  });
});

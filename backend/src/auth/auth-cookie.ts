import type { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { AUTH_COOKIE_NAME } from './auth.constants.js';

/**
 * httpOnly: JavaScript cannot read the cookie (XSS cannot steal the token).
 * secure: HTTPS only in production. sameSite: lax by default; "none" (requires
 * secure) is only for a frontend and backend on different sites.
 */
export function authCookieOptions(config: ConfigService): CookieOptions {
  const sameSite = (
    config.get<string>('COOKIE_SAME_SITE') ?? 'lax'
  ).toLowerCase() as 'lax' | 'strict' | 'none';
  const production = config.get<string>('NODE_ENV') === 'production';
  return {
    httpOnly: true,
    secure: production || sameSite === 'none',
    sameSite,
    path: '/',
  };
}

export function setAuthCookie(
  res: Response,
  config: ConfigService,
  accessToken: string,
  expiresInMs: number,
): void {
  res.cookie(AUTH_COOKIE_NAME, accessToken, {
    ...authCookieOptions(config),
    maxAge: expiresInMs,
  });
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService, type SafeUser } from '../users/users.service.js';
import { AUTH_COOKIE_NAME } from './auth.constants.js';

export interface JwtPayload {
  /** User id. */
  sub: string;
  /** `User.tokenVersion` when the token was issued. Tokens from before this existed have none (= 0). */
  tv?: number;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cookieExtractor = (req: Request): string | null =>
  (req?.cookies as Record<string, string> | undefined)?.[AUTH_COOKIE_NAME] ??
  null;

/**
 * Reads the JWT from the httpOnly cookie (never from a header or the URL).
 * The user is re-loaded from the DB on every request, so the role always comes
 * from the database and a deleted user is rejected immediately.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([cookieExtractor]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<SafeUser> {
    // A token we signed always has a UUID subject. Anything else is rejected here, before it can
    // reach the database (where a malformed id would be a server error instead of a plain 401).
    if (typeof payload.sub !== 'string' || !UUID_PATTERN.test(payload.sub)) {
      throw new UnauthorizedException();
    }
    const found = await this.users.findForAuth(payload.sub);
    // A changed password raised the version: older tokens (other devices) are no longer valid.
    if (!found || (payload.tv ?? 0) !== found.tokenVersion) {
      throw new UnauthorizedException();
    }
    const { tokenVersion: _version, ...user } = found;
    return user;
  }
}

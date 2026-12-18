import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { UsersService, type SafeUser } from '../users/users.service.js';
import { BCRYPT_ROUNDS } from './auth.constants.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { JwtPayload } from './jwt.strategy.js';

export interface AuthResult {
  user: SafeUser;
  accessToken: string;
  /** Lifetime of the token in milliseconds (used for the cookie maxAge). */
  expiresInMs: number;
}

/** Same message for "no such email" and "wrong password" (no user enumeration). */
export const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

@Injectable()
export class AuthService {
  /**
   * A real bcrypt hash of a random string. When the email is unknown we still
   * compare against it, so the response time does not reveal which emails exist.
   */
  private readonly dummyHash: Promise<string> = bcrypt.hash(
    randomBytes(16).toString('hex'),
    BCRYPT_ROUNDS,
  );

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  /** Public registration. The role is never taken from the client: always CUSTOMER. */
  async register(dto: RegisterDto): Promise<AuthResult> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    let user: SafeUser;
    try {
      user = await this.users.createCustomer({
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
      });
    } catch (error) {
      // Unique constraint on email (also covers two simultaneous registrations).
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('This email is already registered');
      }
      throw error;
    }
    return this.issueSession(user, 0);
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const found = await this.users.findByEmailWithPassword(dto.email);
    const hash = found?.password ?? (await this.dummyHash);
    const passwordMatches = await bcrypt.compare(dto.password, hash);

    if (!found || !passwordMatches) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    // Drop the password hash (and the internal token version) before anything leaves this method.
    const { password: _passwordHash, tokenVersion, ...user } = found;
    return this.issueSession(user, tokenVersion);
  }

  /**
   * Changes the password, which signs out every other device (tokenVersion goes up), and returns a
   * fresh session for THIS device so the person stays signed in here.
   */
  async changePassword(
    user: SafeUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthResult> {
    const version = await this.users.changePassword(
      user.id,
      currentPassword,
      newPassword,
    );
    return this.issueSession(user, version);
  }

  /** Signs a token that is valid only while the user's tokenVersion still equals `tokenVersion`. */
  async issueSession(user: SafeUser, tokenVersion: number): Promise<AuthResult> {
    const payload: JwtPayload = { sub: user.id, tv: tokenVersion };
    const accessToken = await this.jwt.signAsync(payload);
    const decoded = this.jwt.decode<{ iat: number; exp: number }>(accessToken);
    return {
      user,
      accessToken,
      expiresInMs: (decoded.exp - decoded.iat) * 1000,
    };
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  );
}

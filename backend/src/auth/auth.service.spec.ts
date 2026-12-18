import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import type { UsersService } from '../users/users.service.js';
import { AuthService, INVALID_CREDENTIALS_MESSAGE } from './auth.service.js';

const SECRET = 'unit-test-secret-that-is-at-least-32-chars-long';

const safeUser = {
  id: '8c1c0a52-6d5e-4a53-a1f0-1f1a7b6a9a11',
  name: 'Rahim Uddin',
  email: 'rahim@example.com',
  phone: null,
  role: 'CUSTOMER' as const,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;
  let users: {
    findByEmailWithPassword: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    createCustomer: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    users = {
      findByEmailWithPassword: vi.fn(),
      findById: vi.fn(),
      createCustomer: vi.fn(),
      changePassword: vi.fn(),
    };
    jwt = new JwtService({ secret: SECRET, signOptions: { expiresIn: '1h' } });
    service = new AuthService(users as unknown as UsersService, jwt);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('register', () => {
    it('hashes the password, creates a CUSTOMER and returns a token without the hash', async () => {
      users.createCustomer.mockResolvedValue(safeUser);

      const result = await service.register({
        name: 'Rahim Uddin',
        email: 'rahim@example.com',
        password: 'correct-horse-battery',
      });

      const input = users.createCustomer.mock.calls[0][0] as {
        passwordHash: string;
        role?: string;
      };
      expect(input.passwordHash).not.toBe('correct-horse-battery');
      expect(
        await bcrypt.compare('correct-horse-battery', input.passwordHash),
      ).toBe(true);
      // The service never passes a role: UsersService always creates CUSTOMER.
      expect(input.role).toBeUndefined();

      expect(result.user).toEqual(safeUser);
      expect(result.user).not.toHaveProperty('password');
      expect(jwt.verify<{ sub: string }>(result.accessToken, { secret: SECRET }).sub).toBe(
        safeUser.id,
      );
      expect(result.expiresInMs).toBe(3600 * 1000);
    });

    it('maps a unique-constraint error to 409 Conflict', async () => {
      users.createCustomer.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.register({
          name: 'Rahim',
          email: 'rahim@example.com',
          password: 'correct-horse-battery',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rethrows unexpected errors', async () => {
      users.createCustomer.mockRejectedValue(new Error('db down'));
      await expect(
        service.register({
          name: 'Rahim',
          email: 'rahim@example.com',
          password: 'correct-horse-battery',
        }),
      ).rejects.toThrow('db down');
    });
  });

  describe('login', () => {
    it('returns the user without the password hash for correct credentials', async () => {
      const hash = await bcrypt.hash('correct-horse-battery', 4);
      users.findByEmailWithPassword.mockResolvedValue({
        ...safeUser,
        password: hash,
        updatedAt: new Date(),
      });

      const result = await service.login({
        email: 'rahim@example.com',
        password: 'correct-horse-battery',
      });

      expect(result.user).not.toHaveProperty('password');
      expect(JSON.stringify(result)).not.toContain(hash);
      expect(result.accessToken).toBeTruthy();
    });

    it('rejects a wrong password with the generic message', async () => {
      const hash = await bcrypt.hash('correct-horse-battery', 4);
      users.findByEmailWithPassword.mockResolvedValue({
        ...safeUser,
        password: hash,
      });

      const attempt = service.login({
        email: 'rahim@example.com',
        password: 'wrong-password',
      });
      await expect(attempt).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(attempt).rejects.toThrow(INVALID_CREDENTIALS_MESSAGE);
    });

    it('rejects an unknown email with the SAME message and still runs a bcrypt compare', async () => {
      users.findByEmailWithPassword.mockResolvedValue(null);
      const compare = vi.spyOn(bcrypt, 'compare');

      const attempt = service.login({
        email: 'nobody@example.com',
        password: 'whatever-password',
      });
      await expect(attempt).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(attempt).rejects.toThrow(INVALID_CREDENTIALS_MESSAGE);
      // Timing protection: a compare against the dummy hash happened.
      expect(compare).toHaveBeenCalled();
    });
  });

  describe('token version', () => {
    const decode = (token: string) =>
      jwt.decode<{ sub: string; tv: number }>(token);

    it('puts the user tokenVersion in the token and keeps it out of the result', async () => {
      const hash = await bcrypt.hash('correct-horse-battery', 4);
      users.findByEmailWithPassword.mockResolvedValue({
        ...safeUser,
        password: hash,
        tokenVersion: 3,
      });

      const result = await service.login({
        email: 'rahim@example.com',
        password: 'correct-horse-battery',
      });

      expect(decode(result.accessToken).tv).toBe(3);
      expect(result.user).not.toHaveProperty('tokenVersion');
      expect(result.user).not.toHaveProperty('password');
    });

    it('registers with version 0', async () => {
      users.createCustomer.mockResolvedValue(safeUser);
      const result = await service.register({
        name: 'Rahim Uddin',
        email: 'rahim@example.com',
        password: 'correct-horse-battery',
      });
      expect(decode(result.accessToken).tv).toBe(0);
    });

    it('changePassword returns a fresh token carrying the NEW version', async () => {
      users.changePassword.mockResolvedValue(4);

      const result = await service.changePassword(
        safeUser,
        'old-password-1',
        'new-password-1',
      );

      expect(users.changePassword).toHaveBeenCalledWith(
        safeUser.id,
        'old-password-1',
        'new-password-1',
      );
      expect(decode(result.accessToken)).toMatchObject({
        sub: safeUser.id,
        tv: 4,
      });
    });

    it('changePassword issues no token when the password change is rejected', async () => {
      users.changePassword.mockRejectedValue(new Error('wrong current'));
      await expect(
        service.changePassword(safeUser, 'bad', 'new-password-1'),
      ).rejects.toThrow('wrong current');
    });
  });
});

import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { UsersService } from '../users/users.service.js';
import { JwtStrategy } from './jwt.strategy.js';

const user = {
  id: '8c1c0a52-6d5e-4a53-a1f0-1f1a7b6a9a11',
  name: 'Rahim Uddin',
  email: 'rahim@example.com',
  phone: null,
  role: 'CUSTOMER' as const,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

describe('JwtStrategy', () => {
  let findForAuth: ReturnType<typeof vi.fn>;
  let strategy: JwtStrategy;

  beforeEach(() => {
    findForAuth = vi.fn();
    const config = {
      getOrThrow: () => 'unit-test-secret-that-is-at-least-32-chars-long',
    } as unknown as ConfigService;
    strategy = new JwtStrategy(config, { findForAuth } as unknown as UsersService);
  });

  it('accepts a token whose version matches and returns the user without tokenVersion', async () => {
    findForAuth.mockResolvedValue({ ...user, tokenVersion: 2 });
    const result = await strategy.validate({ sub: user.id, tv: 2 });
    expect(result).toEqual(user);
    expect(result).not.toHaveProperty('tokenVersion');
  });

  it('rejects an older token after the version went up (password changed)', async () => {
    findForAuth.mockResolvedValue({ ...user, tokenVersion: 3 });
    await expect(strategy.validate({ sub: user.id, tv: 2 })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token from the future (version higher than the database)', async () => {
    findForAuth.mockResolvedValue({ ...user, tokenVersion: 1 });
    await expect(strategy.validate({ sub: user.id, tv: 2 })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('treats a token without a version (issued before this feature) as version 0', async () => {
    findForAuth.mockResolvedValue({ ...user, tokenVersion: 0 });
    await expect(strategy.validate({ sub: user.id })).resolves.toEqual(user);

    findForAuth.mockResolvedValue({ ...user, tokenVersion: 1 });
    await expect(strategy.validate({ sub: user.id })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it.each([undefined, null, 42, '', 'not-a-uuid', "1' OR '1'='1", {}])(
    'rejects the subject %j without touching the database',
    async (sub) => {
      await expect(
        strategy.validate({ sub, tv: 0 } as unknown as { sub: string; tv: number }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(findForAuth).not.toHaveBeenCalled();
    },
  );

  it('rejects a deleted user', async () => {
    findForAuth.mockResolvedValue(null);
    await expect(strategy.validate({ sub: user.id, tv: 0 })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

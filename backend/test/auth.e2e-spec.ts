import { randomUUID } from 'node:crypto';
import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { AUTH_COOKIE_NAME } from '../src/auth/auth.constants.js';
import { Roles } from '../src/auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/** Test-only route that mimics a future admin endpoint. Not part of the real app. */
@Controller('test-admin')
class TestAdminController {
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  adminOnly() {
    return { data: 'secret admin data' };
  }
}

const PASSWORD = 'correct-horse-battery-1';
const createdEmails: string[] = [];
const uniqueEmail = (label: string) => {
  const email = `e2e-${label}-${randomUUID()}@zentro-test.example`;
  createdEmails.push(email);
  return email;
};

/** Returns the auth cookie ("name=value") from a response's Set-Cookie headers. */
function authCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return raw?.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
}
const cookieHeader = (setCookie: string) => setCookie.split(';')[0];

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestAdminController],
    })
      // Rate limiting has its own test below; here it would block the many calls.
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    // Only delete the users this test file created (unique e2e-*@zentro-test.example emails).
    await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
    await app.close();
  });

  async function register(label = 'user') {
    const email = uniqueEmail(label);
    const res = await http()
      .post('/api/auth/register')
      .send({ name: 'Test User', email, password: PASSWORD, phone: '01712345678' });
    return { email, res };
  }

  describe('POST /api/auth/register', () => {
    it('creates a CUSTOMER, sets an httpOnly cookie and never returns the hash', async () => {
      const { email, res } = await register();

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        email,
        name: 'Test User',
        phone: '01712345678',
        role: 'CUSTOMER',
      });
      expect(res.body.data).not.toHaveProperty('password');
      expect(JSON.stringify(res.body)).not.toContain('$2');

      const cookie = authCookie(res);
      expect(cookie).toBeDefined();
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\//);
      expect(cookie).toMatch(/Max-Age=3600/);

      // Stored as a bcrypt hash, not plain text.
      const stored = await prisma.user.findUnique({ where: { email } });
      expect(stored?.password).toMatch(/^\$2[aby]\$12\$/);
      expect(stored?.password).not.toContain(PASSWORD);
    });

    it('rejects a duplicate email with 409', async () => {
      const { email } = await register('dup');
      const again = await http()
        .post('/api/auth/register')
        .send({ name: 'Someone Else', email, password: PASSWORD });
      expect(again.status).toBe(409);
    });

    it('treats email case-insensitively', async () => {
      const { email } = await register('case');
      const again = await http()
        .post('/api/auth/register')
        .send({ name: 'Someone Else', email: email.toUpperCase(), password: PASSWORD });
      expect(again.status).toBe(409);
    });

    it('rejects a role in the body (privilege escalation) and creates nothing', async () => {
      const email = uniqueEmail('escalate');
      const res = await http()
        .post('/api/auth/register')
        .send({ name: 'Mallory', email, password: PASSWORD, role: 'ADMIN' });
      expect(res.status).toBe(400);
      expect(authCookie(res)).toBeUndefined();
      expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
    });

    it.each([
      ['invalid email', { email: 'not-an-email', password: PASSWORD, name: 'Test User' }],
      ['short password', { email: 'ok@zentro-test.example', password: 'short', name: 'Test User' }],
      ['missing name', { email: 'ok@zentro-test.example', password: PASSWORD }],
      [
        'invalid phone',
        { email: 'ok@zentro-test.example', password: PASSWORD, name: 'Test User', phone: '12345' },
      ],
    ])('rejects %s with 400', async (_label, body) => {
      const res = await http().post('/api/auth/register').send(body);
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('signs in with correct credentials and sets the cookie', async () => {
      const { email } = await register('login');
      const res = await http()
        .post('/api/auth/login')
        .send({ email: email.toUpperCase(), password: PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe(email);
      expect(res.body.data).not.toHaveProperty('password');
      expect(authCookie(res)).toMatch(/HttpOnly/i);
    });

    it('returns the same generic 401 for a wrong password and an unknown email', async () => {
      const { email } = await register('badlogin');
      const wrongPassword = await http()
        .post('/api/auth/login')
        .send({ email, password: 'not-the-password' });
      const unknownEmail = await http()
        .post('/api/auth/login')
        .send({ email: uniqueEmail('ghost'), password: PASSWORD });

      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body).toEqual(unknownEmail.body);
      expect(authCookie(wrongPassword)).toBeUndefined();
      expect(authCookie(unknownEmail)).toBeUndefined();
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the current user when the cookie is present', async () => {
      const { email, res: reg } = await register('me');
      const res = await http()
        .get('/api/auth/me')
        .set('Cookie', cookieHeader(authCookie(reg)!));
      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe(email);
      expect(res.body.data.role).toBe('CUSTOMER');
      expect(res.body.data).not.toHaveProperty('password');
    });

    it('returns 401 without a cookie', async () => {
      expect((await http().get('/api/auth/me')).status).toBe(401);
    });

    it('returns 401 for a tampered cookie', async () => {
      const { res: reg } = await register('tamper');
      const cookie = cookieHeader(authCookie(reg)!);
      const res = await http().get('/api/auth/me').set('Cookie', `${cookie}x`);
      expect(res.status).toBe(401);
    });

    it('ignores the token when sent as a Bearer header (cookie only)', async () => {
      const { res: reg } = await register('bearer');
      const token = cookieHeader(authCookie(reg)!).split('=')[1];
      const res = await http()
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    });

    it('returns 401 once the user no longer exists', async () => {
      const { email, res: reg } = await register('deleted');
      await prisma.user.delete({ where: { email } });
      const res = await http()
        .get('/api/auth/me')
        .set('Cookie', cookieHeader(authCookie(reg)!));
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('clears the cookie', async () => {
      const { res: reg } = await register('logout');
      const res = await http()
        .post('/api/auth/logout')
        .set('Cookie', cookieHeader(authCookie(reg)!));

      expect(res.status).toBe(200);
      const cleared = authCookie(res);
      expect(cleared).toBeDefined();
      expect(cleared).toMatch(new RegExp(`^${AUTH_COOKIE_NAME}=;`));
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(cleared).toMatch(/HttpOnly/i);

      // A browser that obeyed the cleared cookie sends nothing: /me is 401.
      expect((await http().get('/api/auth/me')).status).toBe(401);
    });
  });

  describe('role guard', () => {
    it('returns 401 without a token', async () => {
      expect((await http().get('/api/test-admin')).status).toBe(401);
    });

    it('returns 403 for a CUSTOMER', async () => {
      const { res: reg } = await register('customer');
      const res = await http()
        .get('/api/test-admin')
        .set('Cookie', cookieHeader(authCookie(reg)!));
      expect(res.status).toBe(403);
    });

    it('returns 200 for an ADMIN (created directly in the DB, not via the API)', async () => {
      const email = uniqueEmail('admin');
      await prisma.user.create({
        data: {
          name: 'E2E Admin',
          email,
          password: await bcrypt.hash(PASSWORD, 4),
          role: 'ADMIN',
        },
      });
      const login = await http().post('/api/auth/login').send({ email, password: PASSWORD });
      expect(login.status).toBe(200);
      expect(login.body.data.role).toBe('ADMIN');

      const res = await http()
        .get('/api/test-admin')
        .set('Cookie', cookieHeader(authCookie(login)!));
      expect(res.status).toBe(200);
    });
  });
});

describe('Rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    // The real ThrottlerGuard, with a fresh in-memory counter.
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks the 11th login attempt within a minute with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      // An empty body fails validation (400) but still counts towards the limit.
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({});
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('blocks the 6th register attempt within a minute with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(app.getHttpServer()).post('/api/auth/register').send({});
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 400)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});

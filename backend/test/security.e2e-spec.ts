import { randomUUID } from 'node:crypto';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { AUTH_COOKIE_NAME } from '../src/auth/auth.constants.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const PASSWORD = 'correct-horse-battery-1';
const RUN = randomUUID().slice(0, 8);
const SECRET = process.env.JWT_SECRET as string; // set by vitest.config.e2e.ts
const FRONTEND = process.env.FRONTEND_URL ?? 'http://localhost:3000';

interface RouteInfo {
  key: string;
  guards: string[];
  roles: string[];
}

/** Every route of every controller, with the guards and roles that protect it. */
function collectRoutes(app: INestApplication): RouteInfo[] {
  const routes: RouteInfo[] = [];
  const modules = app.get(ModulesContainer);
  const asArray = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : [v as string]);
  const names = (target: object) =>
    ((Reflect.getMetadata(GUARDS_METADATA, target) as { name: string }[] | undefined) ?? []).map((g) => g.name);

  for (const module of modules.values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...a: never[]) => object) | null;
      if (!controller) continue;
      const basePaths = asArray(Reflect.getMetadata(PATH_METADATA, controller) ?? '');
      const classRoles = (Reflect.getMetadata(ROLES_KEY, controller) as string[] | undefined) ?? [];
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name];
        if (typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (method === undefined) continue;
        const subPaths = asArray(Reflect.getMetadata(PATH_METADATA, handler) ?? '');
        const handlerRoles = (Reflect.getMetadata(ROLES_KEY, handler) as string[] | undefined) ?? [];
        for (const base of basePaths) {
          for (const sub of subPaths) {
            const path = `/${[base, sub].filter((p) => p && p !== '/').join('/')}`.replace(/\/+/g, '/');
            routes.push({
              key: `${RequestMethod[method]} ${path}`,
              guards: [...names(controller), ...names(handler)],
              roles: handlerRoles.length ? handlerRoles : classRoles,
            });
          }
        }
      }
    }
  }
  return routes;
}

/** The ONLY routes that may be called without signing in. Adding a route here is a security decision. */
const PUBLIC_ROUTES = [
  'GET /health',
  'GET /health/db',
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/logout',
  'GET /categories',
  'GET /products',
  'GET /products/slug/:slug',
  'GET /products/:id',
].sort();

const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('Security (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;
  const emails = [`e2e-sec-cust-${RUN}@zentro-test.example`, `e2e-sec-admin-${RUN}@zentro-test.example`];
  let customerId: string;
  let adminId: string;
  const http = () => request(app.getHttpServer());
  const withCookie = (token: string) => `${AUTH_COOKIE_NAME}=${token}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = new JwtService({ secret: SECRET });

    const hash = await bcrypt.hash(PASSWORD, 4);
    customerId = (await prisma.user.create({ data: { name: 'Sec Customer', email: emails[0], password: hash } })).id;
    adminId = (await prisma.user.create({ data: { name: 'Sec Admin', email: emails[1], password: hash, role: 'ADMIN' } })).id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  describe('route inventory (default deny)', () => {
    it('only the intended routes are public', () => {
      const routes = collectRoutes(app);
      expect(routes.length).toBeGreaterThan(40); // sanity: the scan really found the controllers
      const publicRoutes = routes.filter((r) => !r.guards.includes('JwtAuthGuard')).map((r) => r.key).sort();
      expect(publicRoutes).toEqual(PUBLIC_ROUTES);
    });

    it('every admin route has RolesGuard and is restricted to ADMIN', () => {
      const admin = collectRoutes(app).filter((r) => r.key.split(' ')[1].startsWith('/admin'));
      expect(admin.length).toBeGreaterThanOrEqual(18);
      for (const route of admin) {
        expect(route.guards, route.key).toEqual(expect.arrayContaining(['JwtAuthGuard', 'RolesGuard']));
        expect(route.roles, route.key).toEqual(['ADMIN']);
      }
    });

    it('JwtAuthGuard comes before RolesGuard on every route that has both', () => {
      for (const route of collectRoutes(app).filter((r) => r.guards.includes('RolesGuard'))) {
        expect(route.guards.indexOf('JwtAuthGuard'), route.key).toBeGreaterThanOrEqual(0);
        expect(route.guards.indexOf('JwtAuthGuard'), route.key).toBeLessThan(route.guards.indexOf('RolesGuard'));
      }
    });
  });

  describe('forged and abused tokens', () => {
    const adminRoute = () => http().get('/api/admin/stats');

    it('control: a genuine admin token works', async () => {
      const token = await jwt.signAsync({ sub: adminId, tv: 0 }, { expiresIn: '5m' });
      expect((await adminRoute().set('Cookie', withCookie(token))).status).toBe(200);
    });

    it('rejects a token signed with a different secret (401)', async () => {
      const forged = await new JwtService({ secret: 'some-other-secret-that-is-long-enough-0123456789' }).signAsync(
        { sub: adminId, tv: 0 },
        { expiresIn: '5m' },
      );
      expect((await adminRoute().set('Cookie', withCookie(forged))).status).toBe(401);
    });

    it('rejects a token with a tampered payload (401)', async () => {
      const token = await jwt.signAsync({ sub: customerId, tv: 0 }, { expiresIn: '5m' });
      const [header, , signature] = token.split('.');
      const forgedPayload = b64url({ sub: adminId, tv: 0, iat: 1, exp: 4102444800 });
      expect((await adminRoute().set('Cookie', withCookie(`${header}.${forgedPayload}.${signature}`))).status).toBe(401);
    });

    it('rejects an unsigned token with alg "none" (401)', async () => {
      const unsigned = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: adminId, tv: 0, exp: 4102444800 })}.`;
      expect((await adminRoute().set('Cookie', withCookie(unsigned))).status).toBe(401);
    });

    it('rejects a token signed with another algorithm (HS512) even with the right secret (401)', async () => {
      const token = await jwt.signAsync({ sub: adminId, tv: 0 }, { expiresIn: '5m', algorithm: 'HS512' });
      expect((await adminRoute().set('Cookie', withCookie(token))).status).toBe(401);
    });

    it('rejects an expired token (401)', async () => {
      const token = await jwt.signAsync({ sub: adminId, tv: 0 }, { expiresIn: '-10s' });
      expect((await adminRoute().set('Cookie', withCookie(token))).status).toBe(401);
    });

    it('rejects a token without a subject, and one for a user that does not exist (401)', async () => {
      const noSub = await jwt.signAsync({ tv: 0 }, { expiresIn: '5m' });
      const ghost = await jwt.signAsync({ sub: randomUUID(), tv: 0 }, { expiresIn: '5m' });
      expect((await http().get('/api/auth/me').set('Cookie', withCookie(noSub))).status).toBe(401);
      expect((await http().get('/api/auth/me').set('Cookie', withCookie(ghost))).status).toBe(401);
    });

    it('rejects a token whose subject is not a UUID without a server error (401)', async () => {
      const token = await jwt.signAsync({ sub: "1' OR '1'='1", tv: 0 }, { expiresIn: '5m' });
      const res = await http().get('/api/auth/me').set('Cookie', withCookie(token));
      expect(res.status).toBeLessThan(500);
      expect([400, 401]).toContain(res.status);
    });

    it('ignores a "role: ADMIN" claim inside a token: the role comes from the database (403)', async () => {
      const token = await jwt.signAsync({ sub: customerId, tv: 0, role: 'ADMIN' }, { expiresIn: '5m' });
      expect((await adminRoute().set('Cookie', withCookie(token))).status).toBe(403);
    });

    it('does not read the token from a header or the URL (401)', async () => {
      const token = await jwt.signAsync({ sub: adminId, tv: 0 }, { expiresIn: '5m' });
      expect((await adminRoute().set('Authorization', `Bearer ${token}`)).status).toBe(401);
      expect((await adminRoute().query({ token, access_token: token })).status).toBe(401);
    });
  });

  describe('browser protections', () => {
    it('sends the standard security headers and hides the framework', async () => {
      const res = await http().get('/api/health');
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['strict-transport-security']).toBeDefined();
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['content-security-policy']).toBeDefined();
      expect(res.headers['referrer-policy']).toBeDefined();
    });

    it('the login cookie is httpOnly, SameSite and site-wide', async () => {
      const res = await http().post('/api/auth/login').send({ email: emails[0], password: PASSWORD });
      expect(res.status).toBe(200);
      const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`))!;
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).toMatch(/Path=\//i);
      expect(cookie).toMatch(/Expires=|Max-Age=/i);
    });

    it('blocks state-changing browser requests from another origin (403) before any work is done', async () => {
      const res = await http().post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: emails[0], password: PASSWORD });
      expect(res.status).toBe(403);
      expect(res.headers['set-cookie']).toBeUndefined();
      const del = await http().delete(`/api/cart/${randomUUID()}`).set('Origin', 'null');
      expect(del.status).toBe(403);
    });

    it('allows the same requests from the frontend origin and without an Origin header', async () => {
      const bad = { email: emails[0], password: 'wrong-password-1' };
      expect((await http().post('/api/auth/login').set('Origin', FRONTEND).send(bad)).status).toBe(401);
      expect((await http().post('/api/auth/login').send(bad)).status).toBe(401);
    });

    it('does not check safe requests (GET from another site still works for public data)', async () => {
      expect((await http().get('/api/products?limit=1').set('Origin', 'https://evil.example')).status).toBe(200);
    });

    it('CORS: another origin gets no permission headers; the frontend origin does, with credentials', async () => {
      const evil = await http().options('/api/cart').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'POST');
      expect(evil.headers['access-control-allow-origin']).not.toBe('https://evil.example');
      const ok = await http().options('/api/cart').set('Origin', FRONTEND).set('Access-Control-Request-Method', 'POST');
      expect(ok.headers['access-control-allow-origin']).toBe(FRONTEND.replace(/\/$/, ''));
      expect(ok.headers['access-control-allow-credentials']).toBe('true');
    });
  });

  describe('error and input hygiene', () => {
    const leaks = (body: unknown) => JSON.stringify(body);

    it('a malformed JSON body is a 400 without a stack trace', async () => {
      const res = await http().post('/api/auth/login').set('Content-Type', 'application/json').send('{"email": ');
      expect(res.status).toBe(400);
      expect(leaks(res.body)).not.toMatch(/node_modules|\.ts:|\.js:|at .*\(/);
    });

    it('a huge body is refused (413)', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(2_000_000) });
      expect(res.status).toBe(413);
    });

    it('unknown routes are 404 and say nothing about the server', async () => {
      const res = await http().get('/api/admin/does-not-exist-' + RUN);
      expect([401, 404]).toContain(res.status); // 401: guards run only on real routes, so 404 expected
      expect(leaks(res.body)).not.toMatch(/node_modules|express|prisma/i);
      expect((await http().get('/api/.env')).status).toBe(404);
      expect((await http().get('/.git/config')).status).toBe(404);
    });

    it('a malformed id is a 400, not a database error', async () => {
      const res = await http().get('/api/products/not-a-uuid');
      expect(res.status).toBe(400);
      expect(leaks(res.body)).not.toMatch(/prisma|postgres|uuid_|invalid input syntax/i);
    });

    it('SQL-looking input is treated as plain text everywhere it is accepted', async () => {
      const evil = "'; DROP TABLE \"User\"; --";
      expect((await http().get('/api/products').query({ q: evil })).status).toBe(200);
      expect((await http().get('/api/products').query({ category: evil })).status).toBe(200);
      expect((await http().get(`/api/products/slug/${encodeURIComponent(evil)}`)).status).toBe(404);
      expect(await prisma.user.count({ where: { email: { in: emails } } })).toBe(2); // tables still there
    });

    it('the API never returns password hashes or the token version for the signed-in user', async () => {
      const login = await http().post('/api/auth/login').send({ email: emails[0], password: PASSWORD });
      const cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
      const me = await http().get('/api/auth/me').set('Cookie', cookie);
      expect(leaks(me.body)).not.toMatch(/\$2[aby]\$|password|tokenVersion/i);
      expect(leaks(login.body)).not.toMatch(/\$2[aby]\$|password|tokenVersion/i);
    });
  });
});

import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { OrdersService } from '../src/orders/orders.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const PASSWORD = 'correct-horse-battery-1';
const RUN = randomUUID().slice(0, 8);
const ADDRESS = {
  recipientName: 'Rahim Uddin',
  phone: '01712345678',
  division: 'Dhaka',
  district: 'Dhaka',
  area: 'Mirpur',
  streetAddress: 'House 12, Road 5',
};

describe('Customer account (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let orders: OrdersService;
  const cookies: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  const names = ['alice', 'bob'];
  const emails = names.map((n) => `e2e-acct-${n}-${RUN}@zentro-test.example`);
  let productId: string;
  const http = () => request(app.getHttpServer());
  const as = (who: string, r: request.Test) => r.set('Cookie', cookies[who]);
  const stock = async () => (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock;

  const cookieFrom = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

  async function login(email: string, password: string) {
    return http().post('/api/auth/login').send({ email, password });
  }
  async function placeOrder(who: string, quantity = 2) {
    await as(who, http().post('/api/cart')).send({ productId, quantity });
    const res = await as(who, http().post('/api/orders')).send({
      shippingAddress: ADDRESS,
      paymentMethod: 'COD',
      idempotencyKey: randomUUID(),
    });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    orders = app.get(OrdersService);

    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [i, name] of names.entries()) {
      userIds[name] = (await prisma.user.create({ data: { name, email: emails[i], password: hash } })).id;
      const res = await login(emails[i], PASSWORD);
      cookies[name] = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    }
    const category = await prisma.category.create({ data: { name: `AcctCat ${RUN}`, slug: `acctcat-${RUN}` } });
    productId = (
      await prisma.product.create({
        data: { name: `Acct item ${RUN}`, slug: `acct-item-${RUN}`, description: 'x', price: 100, stock: 50, categoryId: category.id },
      })
    ).id;
  });

  afterAll(async () => {
    const users = { in: Object.values(userIds) };
    await prisma.order.deleteMany({ where: { userId: users } });
    await prisma.cartItem.deleteMany({ where: { userId: users } });
    await prisma.product.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  it('requires login for every account route (401)', async () => {
    expect((await http().patch('/api/users/me').send({ name: 'X' })).status).toBe(401);
    expect((await http().patch('/api/users/me/password').send({})).status).toBe(401);
    expect((await http().get('/api/addresses')).status).toBe(401);
    expect((await http().post('/api/addresses').send(ADDRESS)).status).toBe(401);
    expect((await http().patch(`/api/addresses/${randomUUID()}`).send({})).status).toBe(401);
    expect((await http().delete(`/api/addresses/${randomUUID()}`)).status).toBe(401);
    expect((await http().post(`/api/orders/${randomUUID()}/cancel`)).status).toBe(401);
  });

  describe('profile', () => {
    it('updates name and phone and never returns the password hash', async () => {
      const res = await as('alice', http().patch('/api/users/me')).send({ name: '  Alice Rahman ', phone: '01912345678' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ name: 'Alice Rahman', phone: '01912345678', email: emails[0], role: 'CUSTOMER' });
      expect(res.body.data.password).toBeUndefined();
    });

    it('can remove the phone number with null, and leave fields alone when they are not sent', async () => {
      const res = await as('alice', http().patch('/api/users/me')).send({ phone: null });
      expect(res.body.data).toMatchObject({ name: 'Alice Rahman', phone: null });
    });

    it.each([
      ['an invalid phone', { phone: '12345' }],
      ['a too-short name', { name: 'A' }],
      ['an empty name', { name: '   ' }],
      ['a role change (privilege escalation)', { role: 'ADMIN' }],
      ['an email change', { email: 'x@example.com' }],
      ['a password in the profile body', { password: 'new-password-123' }],
      ['an id change', { id: randomUUID() }],
    ])('rejects %s (400)', async (_l, body) => {
      expect((await as('alice', http().patch('/api/users/me')).send(body)).status).toBe(400);
    });

    it('left the role, email and password untouched', async () => {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userIds.alice } });
      expect(user.role).toBe('CUSTOMER');
      expect(user.email).toBe(emails[0]);
      expect(await bcrypt.compare(PASSWORD, user.password)).toBe(true);
    });
  });

  describe('password', () => {
    const NEW = 'a-brand-new-passw0rd';
    it.each([
      ['a wrong current password', { currentPassword: 'wrong-password-1', newPassword: NEW }],
      ['the same password again', { currentPassword: PASSWORD, newPassword: PASSWORD }],
      ['a new password that is too short', { currentPassword: PASSWORD, newPassword: 'short' }],
      ['a new password over 72 characters', { currentPassword: PASSWORD, newPassword: 'x'.repeat(73) }],
      ['a missing current password', { newPassword: NEW }],
      ['an extra field', { currentPassword: PASSWORD, newPassword: NEW, role: 'ADMIN' }],
    ])('rejects %s (400, not 401)', async (_l, body) => {
      expect((await as('bob', http().patch('/api/users/me/password')).send(body)).status).toBe(400);
    });

    it('nothing changed after the rejected attempts', async () => {
      expect((await login(emails[1], PASSWORD)).status).toBe(200);
    });

    it('changes the password: the new one signs in, the old one no longer does', async () => {
      const res = await as('bob', http().patch('/api/users/me/password')).send({ currentPassword: PASSWORD, newPassword: NEW });
      expect(res.status).toBe(200);
      cookies.bob = cookieFrom(res);
      expect((await login(emails[1], NEW)).status).toBe(200);
      expect((await login(emails[1], PASSWORD)).status).toBe(401);
      // restore, so later tests that rely on the original password are unaffected
      const restored = await as('bob', http().patch('/api/users/me/password')).send({ currentPassword: NEW, newPassword: PASSWORD });
      expect(restored.status).toBe(200);
      cookies.bob = cookieFrom(restored);
    });

    it('signs out every OTHER device, but keeps this one signed in', async () => {
      // two devices = two sessions of the same user
      const otherDevice = cookieFrom(await login(emails[1], PASSWORD));
      const thisDevice = cookies.bob;
      expect((await http().get('/api/auth/me').set('Cookie', otherDevice)).status).toBe(200);

      const res = await http()
        .patch('/api/users/me/password')
        .set('Cookie', thisDevice)
        .send({ currentPassword: PASSWORD, newPassword: NEW });
      expect(res.status).toBe(200);
      const fresh = cookieFrom(res);

      // the other device's old token is rejected, and so is this device's old token
      expect((await http().get('/api/auth/me').set('Cookie', otherDevice)).status).toBe(401);
      expect((await http().get('/api/auth/me').set('Cookie', thisDevice)).status).toBe(401);
      // this device got a fresh cookie and still works
      const me = await http().get('/api/auth/me').set('Cookie', fresh);
      expect(me.status).toBe(200);
      expect(me.body.data.email).toBe(emails[1]);
      expect(me.body.data.tokenVersion).toBeUndefined();

      // a login after the change works and is valid too
      const again = cookieFrom(await login(emails[1], NEW));
      expect((await http().get('/api/auth/me').set('Cookie', again)).status).toBe(200);

      // a rejected attempt (wrong current password) must NOT sign anyone out
      const rejected = await http().patch('/api/users/me/password').set('Cookie', fresh).send({ currentPassword: 'wrong-password-1', newPassword: PASSWORD });
      expect(rejected.status).toBe(400);
      expect((await http().get('/api/auth/me').set('Cookie', again)).status).toBe(200);

      // restore the original password for the tests after this one
      const restored = await http().patch('/api/users/me/password').set('Cookie', fresh).send({ currentPassword: NEW, newPassword: PASSWORD });
      expect(restored.status).toBe(200);
      cookies.bob = cookieFrom(restored);
      expect((await http().get('/api/auth/me').set('Cookie', again)).status).toBe(401);
    });

    it('a profile update does NOT sign out other devices', async () => {
      const otherDevice = cookieFrom(await login(emails[1], PASSWORD));
      expect((await as('bob', http().patch('/api/users/me')).send({ name: 'Bob Renamed' })).status).toBe(200);
      expect((await http().get('/api/auth/me').set('Cookie', otherDevice)).status).toBe(200);
    });
  });

  describe('address book', () => {
    const ids: string[] = [];

    it('starts empty, then saves and lists addresses (only mine)', async () => {
      expect((await as('alice', http().get('/api/addresses'))).body.data).toEqual([]);
      const created = await as('alice', http().post('/api/addresses')).send(ADDRESS);
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject(ADDRESS);
      expect(created.body.data.userId).toBeUndefined();
      ids.push(created.body.data.id);
      expect((await as('alice', http().get('/api/addresses'))).body.data).toHaveLength(1);
      expect((await as('bob', http().get('/api/addresses'))).body.data).toEqual([]);
    });

    it.each([
      ['an invalid phone', { phone: '123' }],
      ['an unknown division', { division: 'Atlantis' }],
      ['an empty street', { streetAddress: ' ' }],
      ['an unknown field', { userId: randomUUID() }],
    ])('rejects a new address with %s (400)', async (_l, extra) => {
      expect((await as('alice', http().post('/api/addresses')).send({ ...ADDRESS, ...extra })).status).toBe(400);
    });

    it('edits only the fields that are sent, and validates them', async () => {
      const res = await as('alice', http().patch(`/api/addresses/${ids[0]}`)).send({ area: 'Gulshan' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ ...ADDRESS, area: 'Gulshan' });
      expect((await as('alice', http().patch(`/api/addresses/${ids[0]}`)).send({ division: 'Atlantis' })).status).toBe(400);
      expect((await as('alice', http().patch(`/api/addresses/${ids[0]}`)).send({ userId: randomUUID() })).status).toBe(400);
    });

    it('allows at most 5 addresses (409 on the 6th)', async () => {
      for (let i = 0; i < 4; i++) {
        const r = await as('alice', http().post('/api/addresses')).send({ ...ADDRESS, area: `Area ${i}` });
        expect(r.status).toBe(201);
        ids.push(r.body.data.id);
      }
      const sixth = await as('alice', http().post('/api/addresses')).send(ADDRESS);
      expect(sixth.status).toBe(409);
      expect(await prisma.address.count({ where: { userId: userIds.alice } })).toBe(5);
    });

    it("hides other customers' addresses: edit and delete are 404 and change nothing", async () => {
      expect((await as('bob', http().patch(`/api/addresses/${ids[0]}`)).send({ area: 'Hacked' })).status).toBe(404);
      expect((await as('bob', http().delete(`/api/addresses/${ids[0]}`))).status).toBe(404);
      const row = await prisma.address.findUniqueOrThrow({ where: { id: ids[0] } });
      expect(row.area).toBe('Gulshan');
    });

    it('rejects bad ids (400), 404s unknown ones, and deletes my own (204, then 404)', async () => {
      expect((await as('alice', http().delete('/api/addresses/nope'))).status).toBe(400);
      expect((await as('alice', http().delete(`/api/addresses/${randomUUID()}`))).status).toBe(404);
      expect((await as('alice', http().delete(`/api/addresses/${ids[0]}`))).status).toBe(204);
      expect((await as('alice', http().delete(`/api/addresses/${ids[0]}`))).status).toBe(404);
      expect((await as('alice', http().get('/api/addresses'))).body.data).toHaveLength(4);
    });
  });

  describe('cancelling an order', () => {
    it('lets me cancel my pending order, puts the stock back, and cannot be repeated', async () => {
      const before = await stock();
      const id = await placeOrder('alice', 3);
      expect(await stock()).toBe(before - 3);
      const res = await as('alice', http().post(`/api/orders/${id}/cancel`));
      expect(res.status).toBe(200);
      expect(res.body.data.orderStatus).toBe('CANCELLED');
      expect(await stock()).toBe(before);
      expect((await as('alice', http().post(`/api/orders/${id}/cancel`))).status).toBe(409);
      expect(await stock()).toBe(before); // not restored twice
    });

    it("cannot cancel someone else's order (404) and changes nothing", async () => {
      const before = await stock();
      const id = await placeOrder('alice', 1);
      expect((await as('bob', http().post(`/api/orders/${id}/cancel`))).status).toBe(404);
      expect((await prisma.order.findUniqueOrThrow({ where: { id } })).orderStatus).toBe('PENDING');
      expect(await stock()).toBe(before - 1);
      await orders.changeStatus(id, 'CANCELLED'); // tidy up for later stock maths
    });

    it('cannot cancel once the shop has confirmed it (409)', async () => {
      const id = await placeOrder('alice', 1);
      const before = await stock();
      await orders.changeStatus(id, 'CONFIRMED');
      const res = await as('alice', http().post(`/api/orders/${id}/cancel`));
      expect(res.status).toBe(409);
      expect((await prisma.order.findUniqueOrThrow({ where: { id } })).orderStatus).toBe('CONFIRMED');
      expect(await stock()).toBe(before);
    });

    it('rejects a bad order id (400) and an unknown one (404)', async () => {
      expect((await as('alice', http().post('/api/orders/nope/cancel'))).status).toBe(400);
      expect((await as('alice', http().post(`/api/orders/${randomUUID()}/cancel`))).status).toBe(404);
    });

    it('customer cancel racing with the shop confirming: exactly one wins and the stock agrees', async () => {
      for (let round = 0; round < 3; round++) {
        const before = await stock();
        const id = await placeOrder('alice', 2);
        const [cancel, confirm] = await Promise.all([
          as('alice', http().post(`/api/orders/${id}/cancel`)),
          orders.changeStatus(id, 'CONFIRMED').then(
            () => 'ok',
            () => 'failed',
          ),
        ]);
        const final = (await prisma.order.findUniqueOrThrow({ where: { id } })).orderStatus;
        if (final === 'CANCELLED') {
          expect(cancel.status).toBe(200);
          expect(confirm).toBe('failed');
          expect(await stock()).toBe(before);
        } else {
          expect(final).toBe('CONFIRMED');
          expect(cancel.status).toBe(409);
          expect(confirm).toBe('ok');
          expect(await stock()).toBe(before - 2);
        }
        // tidy: a CONFIRMED order can still be cancelled by the shop, which returns its stock
        await orders.changeStatus(id, 'CANCELLED').catch(() => undefined);
      }
    });
  });
});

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

describe('Orders / checkout (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let orders: OrdersService;
  const cookies: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const names = ['alice', 'bob', 'carol'];
  const emails = names.map((n) => `e2e-${n}-${RUN}@zentro-test.example`);
  const http = () => request(app.getHttpServer());
  const as = (who: string, r: request.Test) => r.set('Cookie', cookies[who]);

  const stockOf = async (key: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id: ids[key] } })).stock;
  const addToCart = (who: string, key: string, quantity = 1) =>
    as(who, http().post('/api/cart')).send({ productId: ids[key], quantity });
  const checkout = (who: string, body: Record<string, unknown> = {}) =>
    as(who, http().post('/api/orders')).send({
      shippingAddress: ADDRESS,
      paymentMethod: 'COD',
      idempotencyKey: randomUUID(),
      ...body,
    });
  const clearCart = (who: string) => prisma.cartItem.deleteMany({ where: { userId: userIds[who] } });
  const orderCount = (who: string) => prisma.order.count({ where: { userId: userIds[who] } });

  async function makeProduct(key: string, price: number, stock: number, opts: { isActive?: boolean; id?: string } = {}) {
    const p = await prisma.product.create({
      data: {
        ...(opts.id ? { id: opts.id } : {}),
        name: `Order ${key} ${RUN}`,
        slug: `order-${key}-${RUN}`,
        description: 'x',
        price,
        stock,
        isActive: opts.isActive ?? true,
        categoryId: ids.category,
      },
    });
    ids[key] = p.id;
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
      const user = await prisma.user.create({ data: { name, email: emails[i], password: hash } });
      userIds[name] = user.id;
      const res = await http().post('/api/auth/login').send({ email: emails[i], password: PASSWORD });
      cookies[name] = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    }
    ids.category = (await prisma.category.create({ data: { name: `OrdCat ${RUN}`, slug: `ordcat-${RUN}` } })).id;
    await makeProduct('mat', 1150.5, 20);
    await makeProduct('cable', 0.1, 100);
    await makeProduct('hidden', 100, 5);
    await makeProduct('last', 500, 1);
    // Fixed ids so "good" is always processed before "bad" (products are handled in id order).
    await makeProduct('good', 100, 10, { id: `00000000-0000-4000-8000-0000${RUN}` });
    await makeProduct('bad', 100, 10, { id: `00000001-0000-4000-8000-0000${RUN}` });
  });

  afterAll(async () => {
    const users = { in: Object.values(userIds) };
    await prisma.order.deleteMany({ where: { userId: users } }); // items cascade
    await prisma.cartItem.deleteMany({ where: { userId: users } });
    await prisma.product.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  it('requires login for every order route (401)', async () => {
    expect((await http().post('/api/orders').send({})).status).toBe(401);
    expect((await http().get('/api/orders/my-orders')).status).toBe(401);
    expect((await http().get('/api/orders/quote?district=Dhaka')).status).toBe(401);
    expect((await http().get(`/api/orders/${randomUUID()}`)).status).toBe(401);
  });

  it('rejects checkout with an empty cart (400) and creates nothing', async () => {
    const res = await checkout('alice');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/empty/i);
    expect(await orderCount('alice')).toBe(0);
  });

  describe('validation', () => {
    beforeAll(async () => {
      await addToCart('alice', 'mat');
    });
    afterAll(() => clearCart('alice'));

    it.each([
      ['a client-supplied total', { total: 1 }],
      ['a client-supplied price', { price: 1 }],
      ['a client-supplied subtotal', { subtotal: 1 }],
      ['a client-supplied shippingFee', { shippingFee: 0 }],
      ['a client-supplied userId', { userId: randomUUID() }],
      ['a client-supplied orderStatus', { orderStatus: 'DELIVERED' }],
      ['a client-supplied paymentStatus', { paymentStatus: 'PAID' }],
      ['an unsupported payment method', { paymentMethod: 'BKASH' }],
      ['a missing payment method', { paymentMethod: undefined }],
      ['a missing idempotency key', { idempotencyKey: undefined }],
      ['a non-uuid idempotency key', { idempotencyKey: 'abc' }],
      ['a missing address', { shippingAddress: undefined }],
      ['an invalid phone', { shippingAddress: { ...ADDRESS, phone: '12345' } }],
      ['an unknown division', { shippingAddress: { ...ADDRESS, division: 'Atlantis' } }],
      ['an empty street address', { shippingAddress: { ...ADDRESS, streetAddress: '  ' } }],
      ['an unknown address field', { shippingAddress: { ...ADDRESS, country: 'X' } }],
    ])('rejects %s (400)', async (_label, extra) => {
      expect((await checkout('alice', extra)).status).toBe(400);
    });

    it('created nothing and kept the stock and the cart', async () => {
      expect(await orderCount('alice')).toBe(0);
      expect(await stockOf('mat')).toBe(20);
      expect((await as('alice', http().get('/api/cart'))).body.data.items).toHaveLength(1);
    });
  });

  describe('quote', () => {
    beforeAll(async () => {
      await addToCart('alice', 'mat', 2);
    });
    afterAll(() => clearCart('alice'));

    it('adds 60 inside Dhaka and 120 outside, computed on the server', async () => {
      const dhaka = await as('alice', http().get('/api/orders/quote?district=Dhaka'));
      expect(dhaka.body.data).toEqual({ itemCount: 2, subtotal: '2301.00', shippingFee: '60.00', total: '2361.00', hasIssues: false });
      const far = await as('alice', http().get('/api/orders/quote?district=Sylhet'));
      expect(far.body.data).toMatchObject({ shippingFee: '120.00', total: '2421.00' });
    });
    it('needs a district (400) and charges no shipping for an empty cart', async () => {
      expect((await as('alice', http().get('/api/orders/quote'))).status).toBe(400);
      const empty = await as('bob', http().get('/api/orders/quote?district=Dhaka'));
      expect(empty.body.data).toMatchObject({ itemCount: 0, subtotal: '0.00', shippingFee: '0.00', total: '0.00' });
    });
  });

  describe('placing an order', () => {
    let order: Record<string, any>;
    const key = randomUUID();

    it('creates the order, reduces stock, clears the cart, and prices everything on the server', async () => {
      await addToCart('alice', 'mat', 2);
      await addToCart('alice', 'cable', 3);
      const res = await checkout('alice', { idempotencyKey: key });
      expect(res.status).toBe(201);
      order = res.body.data;
      expect(order.orderNumber).toMatch(/^ZEN-\d{8}-[A-Z2-9]{6}$/);
      expect(order).toMatchObject({
        orderStatus: 'PENDING',
        paymentMethod: 'COD',
        paymentStatus: 'UNPAID',
        subtotal: '2301.30', // 2 x 1150.50 + 3 x 0.10, exact
        shippingFee: '60.00',
        total: '2361.30',
        shippingAddress: ADDRESS,
      });
      expect(order.items).toHaveLength(2);
      expect(order.items.find((i: any) => i.productName === `Order cable ${RUN}`)).toMatchObject({
        quantity: 3, productPrice: '0.10', subtotal: '0.30',
      });
      expect(await stockOf('mat')).toBe(18);
      expect(await stockOf('cable')).toBe(97);
      expect((await as('alice', http().get('/api/cart'))).body.data.items).toEqual([]);
    });

    it('charges 120 for a delivery outside Dhaka', async () => {
      await addToCart('bob', 'mat', 1);
      const res = await checkout('bob', { shippingAddress: { ...ADDRESS, division: 'Chattogram', district: 'Chattogram' } });
      expect(res.body.data).toMatchObject({ shippingFee: '120.00', total: '1270.50' });
    });

    it('sending the same idempotency key again returns the same order and changes nothing (200)', async () => {
      await addToCart('alice', 'mat', 1); // a new cart that must stay untouched
      const again = await checkout('alice', { idempotencyKey: key });
      expect(again.status).toBe(200);
      expect(again.body.data.id).toBe(order.id);
      expect(await orderCount('alice')).toBe(1);
      expect(await stockOf('mat')).toBe(17); // 20 - 2 (alice) - 1 (bob)
      expect((await as('alice', http().get('/api/cart'))).body.data.items).toHaveLength(1);
      await clearCart('alice');
    });

    it('keeps the order unchanged when the product is renamed or its price changes later', async () => {
      await prisma.product.update({ where: { id: ids.mat }, data: { name: `Renamed ${RUN}`, price: 9999 } });
      const res = await as('alice', http().get(`/api/orders/${order.id}`));
      expect(res.body.data.total).toBe('2361.30');
      expect(res.body.data.items.map((i: any) => i.productName)).toContain(`Order mat ${RUN}`);
      await prisma.product.update({ where: { id: ids.mat }, data: { name: `Order mat ${RUN}`, price: 1150.5 } });
    });

    it('uses the current database price at checkout, not the price at "add to cart" time', async () => {
      await addToCart('carol', 'cable', 10);
      await prisma.product.update({ where: { id: ids.cable }, data: { price: 2 } });
      const res = await checkout('carol');
      expect(res.body.data).toMatchObject({ subtotal: '20.00', total: '80.00' });
      await prisma.product.update({ where: { id: ids.cable }, data: { price: 0.1 } });
    });
  });

  describe('failures leave nothing behind', () => {
    afterEach(async () => {
      await clearCart('alice');
      await prisma.product.update({ where: { id: ids.hidden }, data: { isActive: true, stock: 5 } });
    });

    it('refuses when stock dropped below the cart quantity (409)', async () => {
      await addToCart('alice', 'hidden', 4);
      await prisma.product.update({ where: { id: ids.hidden }, data: { stock: 2 } });
      const before = await orderCount('alice');
      const res = await checkout('alice');
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/Only 2/);
      expect(await orderCount('alice')).toBe(before);
      expect(await stockOf('hidden')).toBe(2);
      expect((await as('alice', http().get('/api/cart'))).body.data.items).toHaveLength(1);
    });

    it('refuses an inactive product (409)', async () => {
      await addToCart('alice', 'hidden', 1);
      await prisma.product.update({ where: { id: ids.hidden }, data: { isActive: false } });
      const res = await checkout('alice');
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/no longer available/);
    });

    it('is all-or-nothing: if the second item fails, the first item keeps its stock', async () => {
      await addToCart('alice', 'good', 3);
      await addToCart('alice', 'bad', 4);
      await prisma.product.update({ where: { id: ids.bad }, data: { stock: 1 } });
      const before = await orderCount('alice');
      const res = await checkout('alice');
      expect(res.status).toBe(409);
      expect(await stockOf('good')).toBe(10); // the transaction was rolled back
      expect(await stockOf('bad')).toBe(1);
      expect(await orderCount('alice')).toBe(before);
      await prisma.product.update({ where: { id: ids.bad }, data: { stock: 10 } });
    });
  });

  describe('concurrency', () => {
    it('two customers buying the last item at the same time: exactly one wins, stock never goes negative', async () => {
      await addToCart('alice', 'last', 1);
      await addToCart('bob', 'last', 1);
      const [a, b] = await Promise.all([checkout('alice'), checkout('bob')]);
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
      expect(await stockOf('last')).toBe(0);
      expect((await prisma.orderItem.count({ where: { productId: ids.last } }))).toBe(1);
      await clearCart('alice');
      await clearCart('bob');
    });

    it('the same checkout sent twice at once (double click) creates one order and takes stock once', async () => {
      await addToCart('carol', 'mat', 2);
      const before = await stockOf('mat');
      const key = randomUUID();
      const [a, b] = await Promise.all([checkout('carol', { idempotencyKey: key }), checkout('carol', { idempotencyKey: key })]);
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 201]);
      expect(a.body.data.id).toBe(b.body.data.id);
      expect(await prisma.order.count({ where: { userId: userIds.carol, idempotencyKey: key } })).toBe(1);
      expect(await stockOf('mat')).toBe(before - 2);
    });
  });

  describe('order history', () => {
    it('lists only my orders, newest first, with pagination', async () => {
      const res = await as('alice', http().get('/api/orders/my-orders?limit=1'));
      expect(res.status).toBe(200);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 1 });
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
      expect(res.body.data).toHaveLength(1);
      const all = (await as('alice', http().get('/api/orders/my-orders'))).body.data as { id: string }[];
      const owned = await prisma.order.findMany({ where: { userId: userIds.alice }, select: { id: true } });
      expect(all.map((o) => o.id).sort()).toEqual(owned.map((o) => o.id).sort());
      expect((await as('alice', http().get('/api/orders/my-orders?limit=500'))).status).toBe(400);
      expect((await as('alice', http().get('/api/orders/my-orders?page=0'))).status).toBe(400);
    });

    it("hides other customers' orders (404) and rejects bad ids (400)", async () => {
      const aliceOrder = await prisma.order.findFirstOrThrow({ where: { userId: userIds.alice } });
      expect((await as('bob', http().get(`/api/orders/${aliceOrder.id}`))).status).toBe(404);
      expect((await as('alice', http().get(`/api/orders/${aliceOrder.id}`))).status).toBe(200);
      expect((await as('alice', http().get(`/api/orders/${randomUUID()}`))).status).toBe(404);
      expect((await as('alice', http().get('/api/orders/not-a-uuid'))).status).toBe(400);
    });
  });

  describe('status changes (service level; admin endpoints come in Phase 10)', () => {
    let orderId: string;
    beforeAll(async () => {
      await prisma.product.update({ where: { id: ids.good }, data: { stock: 10 } });
      await addToCart('bob', 'good', 4);
      orderId = (await checkout('bob')).body.data.id;
    });

    it('cancelling puts the stock back, and a cancelled order is final', async () => {
      expect(await stockOf('good')).toBe(6);
      const cancelled = await orders.changeStatus(orderId, 'CANCELLED');
      expect(cancelled.orderStatus).toBe('CANCELLED');
      expect(await stockOf('good')).toBe(10);
      await expect(orders.changeStatus(orderId, 'CANCELLED')).rejects.toThrow(/no longer change/);
      expect(await stockOf('good')).toBe(10); // not restored twice
    });

    it('walks the happy path and marks COD as paid on delivery', async () => {
      await addToCart('bob', 'good', 1);
      const id = (await checkout('bob')).body.data.id;
      for (const status of ['CONFIRMED', 'PROCESSING', 'SHIPPED'] as const) {
        expect((await orders.changeStatus(id, status)).paymentStatus).toBe('UNPAID');
      }
      await expect(orders.changeStatus(id, 'CANCELLED')).rejects.toThrow(); // too late once shipped
      const delivered = await orders.changeStatus(id, 'DELIVERED');
      expect(delivered).toMatchObject({ orderStatus: 'DELIVERED', paymentStatus: 'PAID' });
    });

    it('rejects skipping steps and unknown orders', async () => {
      await addToCart('bob', 'good', 1);
      const id = (await checkout('bob')).body.data.id;
      await expect(orders.changeStatus(id, 'DELIVERED')).rejects.toThrow(/Cannot change/);
      await expect(orders.changeStatus(randomUUID(), 'CONFIRMED')).rejects.toThrow(/not found/);
    });
  });
});

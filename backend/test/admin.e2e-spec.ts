import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const PASSWORD = 'correct-horse-battery-1';
const RUN = randomUUID().slice(0, 8);
const ADDRESS = {
  recipientName: `Rahim ${RUN}`,
  phone: '01712345678',
  division: 'Dhaka',
  district: 'Dhaka',
  area: 'Mirpur',
  streetAddress: 'House 12, Road 5',
};
const ZERO_UUID = '00000000-0000-4000-8000-000000000000';
const MONEY = /^\d+\.\d{2}$/;

describe('Admin back office (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const cookies: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  const names = ['admin', 'alice', 'bob'];
  const emails = names.map((n) => `e2e-adm-${n}-${RUN}@zentro-test.example`);
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: string, r: request.Test) => r.set('Cookie', cookies[who]);
  const stockOf = async (key: string) => (await prisma.product.findUniqueOrThrow({ where: { id: ids[key] } })).stock;

  async function login(email: string) {
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  }
  /** A real order through the real checkout, as the customer. */
  async function placeOrder(who: string, key: string, quantity: number, overrides: Record<string, unknown> = {}) {
    const add = await as(who, http().post('/api/cart')).send({ productId: ids[key], quantity });
    expect(add.status).toBe(201);
    const res = await as(who, http().post('/api/orders')).send({
      shippingAddress: { ...ADDRESS, ...overrides },
      paymentMethod: 'COD',
      idempotencyKey: randomUUID(),
    });
    expect(res.status).toBe(201);
    return res.body.data as { id: string; orderNumber: string; total: string };
  }
  const setStatus = (who: string, id: string, status: unknown) =>
    as(who, http().patch(`/api/admin/orders/${id}/status`)).send({ status });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [i, name] of names.entries()) {
      userIds[name] = (
        await prisma.user.create({
          data: {
            name: `${name} ${RUN}`,
            email: emails[i],
            password: hash,
            phone: name === 'alice' ? '01811112222' : null,
            role: name === 'admin' ? 'ADMIN' : 'CUSTOMER',
          },
        })
      ).id;
      cookies[name] = await login(emails[i]);
    }
    ids.category = (await prisma.category.create({ data: { name: `AdmCat ${RUN}`, slug: `admcat-${RUN}` } })).id;
    const mk = async (key: string, price: string, stock: number, isActive = true) => {
      ids[key] = (
        await prisma.product.create({
          data: { name: `Adm ${key} ${RUN}`, slug: `adm-${key}-${RUN}`, description: 'x', price, stock, isActive, categoryId: ids.category },
        })
      ).id;
    };
    await mk('widget', '100.50', 100);
    await mk('gadget', '250', 100);
    await mk('lowActive', '10', 0);
    await mk('lowInactive', '10', 0, false);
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

  // Every admin route in the whole API (this phase and Phases 5-6). A route added later must be listed here.
  const ADMIN_ROUTES: [method: 'get' | 'post' | 'patch' | 'delete', path: string][] = [
    ['get', '/api/admin/stats'],
    ['get', '/api/admin/orders'],
    ['get', `/api/admin/orders/${ZERO_UUID}`],
    ['patch', `/api/admin/orders/${ZERO_UUID}/status`],
    ['get', '/api/admin/customers'],
    ['get', `/api/admin/customers/${ZERO_UUID}`],
    ['get', '/api/admin/products'],
    ['get', `/api/admin/products/${ZERO_UUID}`],
    ['post', '/api/admin/products'],
    ['patch', `/api/admin/products/${ZERO_UUID}`],
    ['delete', `/api/admin/products/${ZERO_UUID}`],
    ['get', '/api/admin/categories'],
    ['post', '/api/admin/categories'],
    ['patch', `/api/admin/categories/${ZERO_UUID}`],
    ['delete', `/api/admin/categories/${ZERO_UUID}`],
    ['post', `/api/admin/products/${ZERO_UUID}/images`],
    ['patch', `/api/admin/products/${ZERO_UUID}/images/order`],
    ['delete', `/api/admin/products/${ZERO_UUID}/images/${ZERO_UUID}`],
  ];

  describe('access control on every admin route', () => {
    it.each(ADMIN_ROUTES)('%s %s: anonymous gets 401', async (method, path) => {
      expect((await http()[method](path)).status).toBe(401);
    });

    it.each(ADMIN_ROUTES)('%s %s: a CUSTOMER gets 403', async (method, path) => {
      expect((await as('alice', http()[method](path))).status).toBe(403);
    });

    it('a customer cannot change an order status even for their own order', async () => {
      const order = await placeOrder('alice', 'widget', 1);
      expect((await setStatus('alice', order.id, 'CONFIRMED')).status).toBe(403);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(row.orderStatus).toBe('PENDING');
    });

    it('the list above covers every /api/admin route registered in the app', () => {
      // Safety net: if someone adds an admin route and forgets the list above, this fails.
      const instance = app.getHttpAdapter().getInstance() as {
        router?: { stack?: unknown[] };
        _router?: { stack?: unknown[] };
      };
      const stack = (instance.router?.stack ?? instance._router?.stack ?? []) as {
        route?: { path: string; methods: Record<string, boolean> };
      }[];
      const registered = stack
        .filter((l) => l.route?.path.startsWith('/api/admin'))
        .flatMap((l) => Object.keys(l.route!.methods).map((m) => `${m} ${l.route!.path.replace(/:[A-Za-z]+/g, ':x')}`));
      const listed = new Set(ADMIN_ROUTES.map(([m, p]) => `${m} ${p.replaceAll(ZERO_UUID, ':x')}`));
      expect(registered.length).toBeGreaterThanOrEqual(ADMIN_ROUTES.length);
      expect(registered.filter((r) => !listed.has(r))).toEqual([]);
    });
  });

  describe('orders', () => {
    let o1: { id: string; orderNumber: string; total: string };
    let o2: { id: string; orderNumber: string; total: string };

    beforeAll(async () => {
      o1 = await placeOrder('alice', 'widget', 3); // 3 x 100.50 + 60
      o2 = await placeOrder('bob', 'gadget', 2, {
        district: 'Sylhet',
        recipientName: `Karim Sylhet ${RUN}`,
        phone: '01999887766',
      });
    });

    it('lists orders newest first with customer, item count and money strings', async () => {
      const res = await as('admin', http().get(`/api/admin/orders?q=${RUN}&limit=50`));
      expect(res.status).toBe(200);
      const rows = res.body.data as { id: string; createdAt: string; itemCount: number; total: string; customer: { email: string } }[];
      expect(rows.length).toBeGreaterThanOrEqual(3); // alice's earlier order + o1 + o2
      const times = rows.map((r) => new Date(r.createdAt).getTime());
      expect(times).toEqual([...times].sort((a, b) => b - a));
      expect(rows.find((r) => r.id === o1.id)).toMatchObject({ itemCount: 3, total: '361.50', customer: { email: emails[1] } });
      expect(res.body.meta).toMatchObject({ page: 1, limit: 50 });
    });

    it('paginates', async () => {
      const res = await as('admin', http().get(`/api/admin/orders?q=${RUN}&limit=1&page=2`));
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(3);
      expect(res.body.meta.totalPages).toBe(res.body.meta.total);
    });

    it.each([
      ['order number', () => o1.orderNumber.toLowerCase(), 1],
      ['customer name', () => `bob ${RUN}`, 1],
      ['customer email', () => emails[2], 1],
      ['account phone', () => '01811112222', 2], // alice owns two orders at this point
      ['delivery name', () => `Karim Sylhet ${RUN}`, 1],
      ['delivery phone', () => '01999887766', 1],
    ])('searches by %s', async (_label, term, expected) => {
      const res = await as('admin', http().get(`/api/admin/orders?q=${encodeURIComponent(term())}`));
      expect(res.status).toBe(200);
      expect(res.body.meta.total).toBe(expected);
    });

    it('treats % and _ in the search as plain text', async () => {
      for (const q of ['%', '_', '%25']) {
        const res = await as('admin', http().get(`/api/admin/orders?q=${encodeURIComponent(q)}`));
        expect(res.status).toBe(200);
        expect(res.body.meta.total).toBe(0);
      }
    });

    it('filters by status', async () => {
      const res = await as('admin', http().get(`/api/admin/orders?status=PENDING&q=${RUN}`));
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data.every((r: { orderStatus: string }) => r.orderStatus === 'PENDING')).toBe(true);
      const none = await as('admin', http().get(`/api/admin/orders?status=DELIVERED&q=${RUN}`));
      expect(none.body.meta.total).toBe(0);
    });

    it.each([
      ['an unknown status', '?status=SHIPPING'],
      ['page 0', '?page=0'],
      ['limit 51', '?limit=51'],
      ['a non-numeric page', '?page=abc'],
      ['an unknown parameter', '?sort=hack'],
      ['a 101-character search', `?q=${'x'.repeat(101)}`],
    ])('rejects %s (400)', async (_l, qs) => {
      expect((await as('admin', http().get(`/api/admin/orders${qs}`))).status).toBe(400);
    });

    it('shows the detail: items, address snapshot, customer and next statuses; no password', async () => {
      const res = await as('admin', http().get(`/api/admin/orders/${o2.id}`));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        orderNumber: o2.orderNumber,
        orderStatus: 'PENDING',
        paymentMethod: 'COD',
        paymentStatus: 'UNPAID',
        subtotal: '500.00',
        shippingFee: '120.00',
        total: '620.00',
        shippingAddress: { district: 'Sylhet', phone: '01999887766' },
        customer: { id: userIds.bob, email: emails[2] },
        nextStatuses: ['CONFIRMED', 'CANCELLED'],
      });
      expect(res.body.data.items).toEqual([
        expect.objectContaining({ productName: `Adm gadget ${RUN}`, productPrice: '250.00', quantity: 2, subtotal: '500.00' }),
      ]);
      expect(JSON.stringify(res.body)).not.toMatch(/password|\$2[aby]\$/i);
    });

    it('unknown order is 404 and a malformed id is 400', async () => {
      expect((await as('admin', http().get(`/api/admin/orders/${ZERO_UUID}`))).status).toBe(404);
      expect((await as('admin', http().get('/api/admin/orders/not-a-uuid'))).status).toBe(400);
      expect((await setStatus('admin', ZERO_UUID, 'CONFIRMED')).status).toBe(404);
    });

    it('walks an order through the whole flow; delivery marks the COD order as PAID', async () => {
      const order = await placeOrder('alice', 'widget', 1);
      for (const [to, paid] of [
        ['CONFIRMED', 'UNPAID'],
        ['PROCESSING', 'UNPAID'],
        ['SHIPPED', 'UNPAID'],
        ['DELIVERED', 'PAID'],
      ] as const) {
        const res = await setStatus('admin', order.id, to);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ orderStatus: to, paymentStatus: paid, customer: { id: userIds.alice } });
      }
      const done = await as('admin', http().get(`/api/admin/orders/${order.id}`));
      expect(done.body.data.nextStatuses).toEqual([]);
      // The customer sees the new status too.
      const mine = await as('alice', http().get(`/api/orders/${order.id}`));
      expect(mine.body.data).toMatchObject({ orderStatus: 'DELIVERED', paymentStatus: 'PAID' });
    });

    it.each([
      ['skipping a step (PENDING -> SHIPPED)', 'PENDING', 'SHIPPED'],
      ['going back (CONFIRMED -> PENDING)', 'CONFIRMED', 'PENDING'],
      ['delivering before shipping (PROCESSING -> DELIVERED)', 'PROCESSING', 'DELIVERED'],
      ['cancelling a shipped order', 'SHIPPED', 'CANCELLED'],
      ['changing a delivered order', 'DELIVERED', 'CANCELLED'],
      ['changing a cancelled order', 'CANCELLED', 'PENDING'],
      ['the same status again', 'PENDING', 'PENDING'],
    ])('rejects %s with 400 and changes nothing', async (_l, from, to) => {
      const order = await placeOrder('bob', 'widget', 1);
      await prisma.order.update({ where: { id: order.id }, data: { orderStatus: from as 'PENDING' } });
      const stockBefore = await stockOf('widget');
      const res = await setStatus('admin', order.id, to);
      expect(res.status).toBe(400);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(row.orderStatus).toBe(from);
      expect(row.paymentStatus).toBe('UNPAID');
      expect(await stockOf('widget')).toBe(stockBefore);
    });

    it.each([
      ['an unknown status', { status: 'SHIPPING' }],
      ['a missing status', {}],
      ['a lower-case status', { status: 'confirmed' }],
      ['a number', { status: 1 }],
      ['an extra field (paymentStatus)', { status: 'CONFIRMED', paymentStatus: 'PAID' }],
      ['an extra field (total)', { status: 'CONFIRMED', total: 1 }],
    ])('rejects %s in the body (400)', async (_l, body) => {
      const order = await placeOrder('bob', 'widget', 1);
      const res = await as('admin', http().patch(`/api/admin/orders/${order.id}/status`)).send(body);
      expect(res.status).toBe(400);
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).orderStatus).toBe('PENDING');
    });

    it.each(['CONFIRMED', 'PROCESSING'] as const)('admin cancel at %s returns the stock exactly once', async (at) => {
      const before = await stockOf('gadget');
      const order = await placeOrder('alice', 'gadget', 4);
      expect(await stockOf('gadget')).toBe(before - 4);
      expect((await setStatus('admin', order.id, 'CONFIRMED')).status).toBe(200);
      if (at === 'PROCESSING') expect((await setStatus('admin', order.id, 'PROCESSING')).status).toBe(200);

      const cancel = await setStatus('admin', order.id, 'CANCELLED');
      expect(cancel.status).toBe(200);
      expect(cancel.body.data.orderStatus).toBe('CANCELLED');
      expect(await stockOf('gadget')).toBe(before);

      // A second cancel is refused and must not return the stock again.
      expect((await setStatus('admin', order.id, 'CANCELLED')).status).toBe(400);
      expect(await stockOf('gadget')).toBe(before);
    });

    it('admin can cancel a PENDING order too', async () => {
      const before = await stockOf('widget');
      const order = await placeOrder('bob', 'widget', 2);
      expect((await setStatus('admin', order.id, 'CANCELLED')).status).toBe(200);
      expect(await stockOf('widget')).toBe(before);
    });

    it('the customer can still cancel only PENDING orders themselves', async () => {
      const order = await placeOrder('alice', 'widget', 1);
      expect((await setStatus('admin', order.id, 'CONFIRMED')).status).toBe(200);
      const res = await as('alice', http().post(`/api/orders/${order.id}/cancel`));
      expect(res.status).toBe(409);
    });

    it('two admins changing the same order at once: exactly one wins and the stock comes back once', async () => {
      for (let round = 0; round < 3; round++) {
        const before = await stockOf('widget');
        const order = await placeOrder('bob', 'widget', 2);
        const results = await Promise.all([
          setStatus('admin', order.id, 'CANCELLED'),
          setStatus('admin', order.id, 'CANCELLED'),
        ]);
        const codes = results.map((r) => r.status).sort((a, b) => a - b);
        expect(codes[0]).toBe(200); // one winner
        expect([400, 409]).toContain(codes[1]); // 409 if both read PENDING, 400 if the loser read after the winner
        expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).orderStatus).toBe('CANCELLED');
        expect(await stockOf('widget')).toBe(before);
      }
    });

    it('an admin confirm racing an admin cancel never leaves a half-done state', async () => {
      const before = await stockOf('widget');
      const order = await placeOrder('bob', 'widget', 1);
      const [a, b] = await Promise.all([setStatus('admin', order.id, 'CONFIRMED'), setStatus('admin', order.id, 'CANCELLED')]);
      expect([200, 400, 409]).toContain(a.status);
      expect([200, 400, 409]).toContain(b.status);
      // Cancel is allowed both before and after the confirm, so the order always ends cancelled with its stock back
      // (unless the cancel itself lost the race with a 409: then the order is simply CONFIRMED and the stock still held).
      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      if (row.orderStatus === 'CANCELLED') {
        expect(await stockOf('widget')).toBe(before);
      } else {
        expect(row.orderStatus).toBe('CONFIRMED');
        expect(b.status).toBe(409);
        expect(await stockOf('widget')).toBe(before - 1);
      }
    });
  });

  describe('customers', () => {
    it('lists customers without ever exposing passwords, and without admins', async () => {
      const res = await as('admin', http().get(`/api/admin/customers?q=${RUN}&limit=50`));
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/password|\$2[aby]\$/i);
      const list = res.body.data as { id: string; email: string }[];
      expect(list.map((c) => c.email).sort()).toEqual([emails[1], emails[2]].sort());
      expect(list.some((c) => c.id === userIds.admin)).toBe(false);
      expect(Object.keys(list[0]).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'orderCount', 'phone', 'totalSpent']);
    });

    it('shows order count (all) and total spent (non-cancelled only), matching the database', async () => {
      const res = await as('admin', http().get(`/api/admin/customers?q=${encodeURIComponent(emails[1])}`));
      const alice = res.body.data[0];
      const rows = await prisma.order.findMany({ where: { userId: userIds.alice } });
      const spent = rows
        .filter((o) => o.orderStatus !== 'CANCELLED')
        .reduce((sum, o) => sum.add(o.total), new Prisma.Decimal(0));
      expect(rows.some((o) => o.orderStatus === 'CANCELLED')).toBe(true); // only meaningful with a cancelled order
      expect(alice.orderCount).toBe(rows.length);
      expect(alice.totalSpent).toBe(spent.toFixed(2));
    });

    it('searches by name, email and phone, paginates, and treats % as text', async () => {
      const byPhone = await as('admin', http().get('/api/admin/customers?q=01811112222'));
      expect(byPhone.body.data.map((c: { email: string }) => c.email)).toContain(emails[1]);
      const byName = await as('admin', http().get(`/api/admin/customers?q=${encodeURIComponent(`BOB ${RUN}`)}`));
      expect(byName.body.meta.total).toBe(1);
      const page = await as('admin', http().get(`/api/admin/customers?q=${RUN}&limit=1&page=2`));
      expect(page.body.data).toHaveLength(1);
      expect(page.body.meta).toMatchObject({ total: 2, totalPages: 2 });
      const wild = await as('admin', http().get('/api/admin/customers?q=%25'));
      expect(wild.body.meta.total).toBe(0);
    });

    it('shows a customer with recent orders and the same numbers as the list', async () => {
      const res = await as('admin', http().get(`/api/admin/customers/${userIds.alice}`));
      expect(res.status).toBe(200);
      const d = res.body.data;
      expect(d).toMatchObject({ id: userIds.alice, email: emails[1], phone: '01811112222' });
      const list = await as('admin', http().get(`/api/admin/customers?q=${encodeURIComponent(emails[1])}`));
      expect(d.orderCount).toBe(list.body.data[0].orderCount);
      expect(d.totalSpent).toBe(list.body.data[0].totalSpent);
      expect(d.recentOrders.length).toBe(Math.min(10, d.orderCount));
      expect(d.recentOrders[0]).toEqual(
        expect.objectContaining({ orderNumber: expect.stringMatching(/^ZEN-/), total: expect.stringMatching(MONEY), itemCount: expect.any(Number) }),
      );
      expect(JSON.stringify(res.body)).not.toMatch(/password|\$2[aby]\$/i);
    });

    it('a customer without orders shows zeros; an admin account, an unknown id and a bad id are errors', async () => {
      const lonely = await prisma.user.create({
        data: { name: `Lonely ${RUN}`, email: `e2e-adm-lonely-${RUN}@zentro-test.example`, password: 'x' },
      });
      userIds.lonely = lonely.id;
      emails.push(lonely.email);
      const res = await as('admin', http().get(`/api/admin/customers/${lonely.id}`));
      expect(res.body.data).toMatchObject({ orderCount: 0, totalSpent: '0.00', recentOrders: [] });
      expect((await as('admin', http().get(`/api/admin/customers/${userIds.admin}`))).status).toBe(404);
      expect((await as('admin', http().get(`/api/admin/customers/${ZERO_UUID}`))).status).toBe(404);
      expect((await as('admin', http().get('/api/admin/customers/nope'))).status).toBe(400);
    });

    it('there is no way to delete or edit a customer through the admin API', async () => {
      for (const method of ['delete', 'patch', 'put'] as const) {
        const res = await as('admin', http()[method](`/api/admin/customers/${userIds.bob}`));
        expect(res.status).toBe(404);
      }
      expect(await prisma.user.count({ where: { id: userIds.bob } })).toBe(1);
    });
  });

  describe('dashboard stats', () => {
    it('matches the database (computed independently in the test)', async () => {
      const res = await as('admin', http().get('/api/admin/stats'));
      expect(res.status).toBe(200);
      const s = res.body.data;

      const orders = await prisma.order.findMany({ select: { total: true, orderStatus: true, createdAt: true } });
      const live = orders.filter((o) => o.orderStatus !== 'CANCELLED');
      const sum = (list: typeof orders) => list.reduce((a, o) => a.add(o.total), new Prisma.Decimal(0)).toFixed(2);

      // Independent "start of today in Dhaka": the date on a Dhaka wall clock, midnight at +06:00.
      const dhakaDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const todayStart = new Date(`${dhakaDate}T00:00:00+06:00`);
      const since = (daysBack: number) => new Date(todayStart.getTime() - daysBack * 86_400_000);
      const after = (d: Date) => live.filter((o) => o.createdAt >= d);

      expect(s.orders.total).toBe(orders.length);
      for (const status of ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']) {
        expect(s.orders.byStatus[status]).toBe(orders.filter((o) => o.orderStatus === status).length);
      }
      expect(s.revenue).toEqual({
        total: sum(live),
        today: sum(after(todayStart)),
        last7Days: sum(after(since(6))),
        last30Days: sum(after(since(29))),
      });
      expect(s.customers).toBe(await prisma.user.count({ where: { role: 'CUSTOMER' } }));
      expect(s.products).toEqual({
        active: await prisma.product.count({ where: { isActive: true } }),
        inactive: await prisma.product.count({ where: { isActive: false } }),
      });

      const low = await prisma.product.findMany({
        where: { isActive: true, stock: { lte: 5 } },
        orderBy: [{ stock: 'asc' }, { name: 'asc' }],
        take: 10,
      });
      const lowIds = s.lowStock.map((p: { id: string }) => p.id);
      expect(lowIds).toEqual(low.map((p) => p.id));
      expect(lowIds).toContain(ids.lowActive);
      expect(lowIds).not.toContain(ids.lowInactive);
      expect(s.lowStockThreshold).toBe(5);

      const recent = await prisma.order.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 5 });
      expect(s.recentOrders.map((o: { id: string }) => o.id)).toEqual(recent.map((o) => o.id));
      expect(s.recentOrders[0]).toEqual(
        expect.objectContaining({ orderNumber: expect.any(String), customerName: expect.any(String), total: expect.stringMatching(MONEY) }),
      );
    });

    it('reacts to a new order and to a cancel (delta check on the exact amounts)', async () => {
      const get = async () => (await as('admin', http().get('/api/admin/stats'))).body.data;
      const before = await get();
      const order = await placeOrder('alice', 'widget', 2); // 201.00 + 60.00
      const placed = await get();
      expect(placed.orders.byStatus.PENDING).toBe(before.orders.byStatus.PENDING + 1);
      expect(new Prisma.Decimal(placed.revenue.total).sub(before.revenue.total).toFixed(2)).toBe('261.00');
      expect(new Prisma.Decimal(placed.revenue.last30Days).sub(before.revenue.last30Days).toFixed(2)).toBe('261.00');

      expect((await setStatus('admin', order.id, 'CANCELLED')).status).toBe(200);
      const cancelled = await get();
      expect(cancelled.revenue.total).toBe(before.revenue.total); // cancelled orders are not revenue
      expect(cancelled.orders.byStatus.CANCELLED).toBe(before.orders.byStatus.CANCELLED + 1);
      expect(cancelled.orders.byStatus.PENDING).toBe(before.orders.byStatus.PENDING);
    });

    it('lists a product as low stock once its stock drops to the threshold, and not at 6', async () => {
      await prisma.product.update({ where: { id: ids.gadget }, data: { stock: 5 } });
      let low = (await as('admin', http().get('/api/admin/stats'))).body.data.lowStock as { id: string }[];
      const dbLow = await prisma.product.findMany({
        where: { isActive: true, stock: { lte: 5 } },
        orderBy: [{ stock: 'asc' }, { name: 'asc' }],
        take: 10,
      });
      expect(low.map((p) => p.id)).toEqual(dbLow.map((p) => p.id));
      await prisma.product.update({ where: { id: ids.gadget }, data: { stock: 6 } });
      low = (await as('admin', http().get('/api/admin/stats'))).body.data.lowStock;
      expect(low.map((p) => p.id)).not.toContain(ids.gadget);
      await prisma.product.update({ where: { id: ids.gadget }, data: { stock: 100 } });
    });
  });

  describe('products and categories used by the admin screens', () => {
    it('the admin product list includes inactive products and can filter them', async () => {
      const all = await as('admin', http().get(`/api/admin/products?q=${RUN}&limit=50`));
      expect(all.body.data.map((p: { id: string }) => p.id)).toContain(ids.lowInactive);
      const inactive = await as('admin', http().get(`/api/admin/products?q=${RUN}&isActive=false`));
      expect(inactive.body.data.length).toBeGreaterThan(0);
      expect(inactive.body.data.every((p: { isActive: boolean }) => !p.isActive)).toBe(true);
      // The shop front never shows it.
      const pub = await http().get(`/api/products?q=${RUN}&limit=50`);
      expect(pub.body.data.map((p: { id: string }) => p.id)).not.toContain(ids.lowInactive);
    });

    it('create, edit stock, deactivate and reactivate a product', async () => {
      const created = await as('admin', http().post('/api/admin/products')).send({
        name: `Adm created ${RUN}`,
        description: 'made by the admin e2e test',
        price: 199.5,
        compareAtPrice: 299,
        stock: 12,
        categoryId: ids.category,
      });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      expect(created.body.data).toMatchObject({ stock: 12, isActive: true });

      const stock = await as('admin', http().patch(`/api/admin/products/${id}`)).send({ stock: 40 });
      expect(stock.body.data.stock).toBe(40);
      const off = await as('admin', http().patch(`/api/admin/products/${id}`)).send({ isActive: false });
      expect(off.body.data.isActive).toBe(false);
      expect((await http().get(`/api/products/${id}`)).status).toBe(404);
      const on = await as('admin', http().patch(`/api/admin/products/${id}`)).send({ isActive: true });
      expect(on.body.data.isActive).toBe(true);
    });

    it('can remove the struck-through price with null, even when the price rises above it', async () => {
      const created = await as('admin', http().post('/api/admin/products')).send({
        name: `Adm sale ${RUN}`,
        description: 'x',
        price: 100,
        compareAtPrice: 150,
        stock: 1,
        categoryId: ids.category,
      });
      const id = created.body.data.id as string;
      // Without clearing, a price above the old compareAtPrice is refused.
      expect((await as('admin', http().patch(`/api/admin/products/${id}`)).send({ price: 200 })).status).toBe(400);
      const res = await as('admin', http().patch(`/api/admin/products/${id}`)).send({ price: 200, compareAtPrice: null });
      expect(res.status).toBe(200);
      expect(res.body.data.compareAtPrice).toBeNull();
      expect(Number(res.body.data.price)).toBe(200);
    });

    it('the admin category list counts inactive products too, and a category with products cannot be deleted', async () => {
      const res = await as('admin', http().get('/api/admin/categories'));
      expect(res.status).toBe(200);
      const mine = res.body.data.find((c: { id: string }) => c.id === ids.category);
      const total = await prisma.product.count({ where: { categoryId: ids.category } });
      expect(mine._count.products).toBe(total);
      expect(total).toBeGreaterThan(await prisma.product.count({ where: { categoryId: ids.category, isActive: true } }));
      expect((await as('admin', http().delete(`/api/admin/categories/${ids.category}`))).status).toBe(409);
    });

    it('category create, rename and delete', async () => {
      const created = await as('admin', http().post('/api/admin/categories')).send({ name: `AdmTmp ${RUN}`, description: 'temp' });
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      const renamed = await as('admin', http().patch(`/api/admin/categories/${id}`)).send({ name: `AdmTmp2 ${RUN}` });
      expect(renamed.body.data.name).toBe(`AdmTmp2 ${RUN}`);
      expect((await as('admin', http().delete(`/api/admin/categories/${id}`))).status).toBe(204);
    });
  });
});

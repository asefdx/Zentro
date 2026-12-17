import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const PASSWORD = 'correct-horse-battery-1';
const RUN = randomUUID().slice(0, 8);

describe('Cart (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let alice: string; // cookie
  let bob: string;
  const emails = [`e2e-alice-${RUN}@zentro-test.example`, `e2e-bob-${RUN}@zentro-test.example`];
  const ids: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const as = (cookie: string, r: request.Test) => r.set('Cookie', cookie);

  async function signIn(email: string) {
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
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

    const hash = await bcrypt.hash(PASSWORD, 4);
    for (const [i, email] of emails.entries()) {
      await prisma.user.create({ data: { name: i ? 'Bob' : 'Alice', email, password: hash } });
    }
    alice = await signIn(emails[0]);
    bob = await signIn(emails[1]);

    const category = await prisma.category.create({ data: { name: `CartCat ${RUN}`, slug: `cartcat-${RUN}` } });
    const make = async (key: string, price: number, stock: number, isActive = true) => {
      const p = await prisma.product.create({
        data: { name: `Cart ${key} ${RUN}`, slug: `cart-${key}-${RUN}`, description: 'x', price, stock, isActive, categoryId: category.id },
      });
      ids[key] = p.id;
    };
    await make('mat', 1150.5, 10);
    await make('cable', 0.1, 100);
    await make('last', 500, 2);
    await make('hidden', 100, 5, false);
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { name: { contains: RUN } } }); // cart items cascade
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  it('requires login for every cart route (401)', async () => {
    expect((await http().get('/api/cart')).status).toBe(401);
    expect((await http().post('/api/cart').send({ productId: ids.mat })).status).toBe(401);
    expect((await http().patch(`/api/cart/${randomUUID()}`).send({ quantity: 1 })).status).toBe(401);
    expect((await http().delete(`/api/cart/${randomUUID()}`)).status).toBe(401);
  });

  it('starts empty', async () => {
    const res = await as(alice, http().get('/api/cart'));
    expect(res.body.data).toEqual({ items: [], totalItems: 0, subtotal: '0.00', hasIssues: false });
  });

  it('adds a product (default quantity 1) and computes prices on the server', async () => {
    const res = await as(alice, http().post('/api/cart')).send({ productId: ids.mat });
    expect(res.status).toBe(201);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      quantity: 1,
      unitPrice: '1150.50',
      lineTotal: '1150.50',
      available: true,
      product: { name: `Cart mat ${RUN}`, stock: 10, image: null },
    });
    expect(res.body.data.subtotal).toBe('1150.50');
  });

  it('adding the same product again increases the quantity instead of duplicating the line', async () => {
    const res = await as(alice, http().post('/api/cart')).send({ productId: ids.mat, quantity: 2 });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].quantity).toBe(3);
    expect(res.body.data.totalItems).toBe(3);
    expect(res.body.data.subtotal).toBe('3451.50');
  });

  it('keeps decimal totals exact (3 x 0.10 = 0.30)', async () => {
    const res = await as(alice, http().post('/api/cart')).send({ productId: ids.cable, quantity: 3 });
    const cable = res.body.data.items.find((i: { productId: string }) => i.productId === ids.cable);
    expect(cable.lineTotal).toBe('0.30');
    expect(res.body.data.subtotal).toBe('3451.80');
  });

  it('refuses to add more than the stock, counting what is already in the cart (409)', async () => {
    expect((await as(alice, http().post('/api/cart')).send({ productId: ids.last, quantity: 3 })).status).toBe(409);
    expect((await as(alice, http().post('/api/cart')).send({ productId: ids.last, quantity: 2 })).status).toBe(201);
    const again = await as(alice, http().post('/api/cart')).send({ productId: ids.last, quantity: 1 });
    expect(again.status).toBe(409);
    expect(again.body.message).toMatch(/Only 2/);
  });

  it('cannot add inactive or unknown products (404)', async () => {
    expect((await as(alice, http().post('/api/cart')).send({ productId: ids.hidden })).status).toBe(404);
    expect((await as(alice, http().post('/api/cart')).send({ productId: randomUUID() })).status).toBe(404);
  });

  it.each([
    ['zero quantity', { quantity: 0 }],
    ['negative quantity', { quantity: -2 }],
    ['fractional quantity', { quantity: 1.5 }],
    ['quantity over 99', { quantity: 100 }],
    ['text quantity', { quantity: 'many' }],
    ['a client-supplied price', { price: 1 }],
    ['a client-supplied userId', { userId: randomUUID() }],
  ])('rejects %s (400)', async (_label, extra) => {
    const res = await as(alice, http().post('/api/cart')).send({ productId: ids.mat, ...extra });
    expect(res.status).toBe(400);
  });

  it('rejects a non-uuid productId (400)', async () => {
    expect((await as(alice, http().post('/api/cart')).send({ productId: 'nope' })).status).toBe(400);
  });

  it('updates a quantity, rejects 0 and too-large quantities', async () => {
    const cart = (await as(alice, http().get('/api/cart'))).body.data;
    const line = cart.items.find((i: { productId: string }) => i.productId === ids.mat);
    const ok = await as(alice, http().patch(`/api/cart/${line.id}`)).send({ quantity: 5 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.items.find((i: { id: string }) => i.id === line.id).quantity).toBe(5);
    expect((await as(alice, http().patch(`/api/cart/${line.id}`)).send({ quantity: 0 })).status).toBe(400);
    expect((await as(alice, http().patch(`/api/cart/${line.id}`)).send({ quantity: 11 })).status).toBe(409); // stock is 10
    expect((await as(alice, http().patch(`/api/cart/${line.id}`)).send({ quantity: 2, price: 1 })).status).toBe(400);
  });

  it("keeps carts private: Bob has his own empty cart and cannot touch Alice's lines (404)", async () => {
    expect((await as(bob, http().get('/api/cart'))).body.data.items).toEqual([]);
    const aliceLine = (await as(alice, http().get('/api/cart'))).body.data.items[0];
    expect((await as(bob, http().patch(`/api/cart/${aliceLine.id}`)).send({ quantity: 1 })).status).toBe(404);
    expect((await as(bob, http().delete(`/api/cart/${aliceLine.id}`))).status).toBe(404);
    const still = await as(alice, http().get('/api/cart'));
    expect(still.body.data.items.map((i: { id: string }) => i.id)).toContain(aliceLine.id);
  });

  it('flags a line when stock drops or the product is deactivated, and excludes it from the subtotal', async () => {
    await prisma.product.update({ where: { id: ids.last }, data: { stock: 1 } });
    await prisma.product.update({ where: { id: ids.cable }, data: { isActive: false } });
    const cart = (await as(alice, http().get('/api/cart'))).body.data;
    expect(cart.hasIssues).toBe(true);
    const byProduct = (id: string) => cart.items.find((i: { productId: string }) => i.productId === id);
    expect(byProduct(ids.last)).toMatchObject({ available: false, issue: 'Only 1 left in stock' });
    expect(byProduct(ids.cable)).toMatchObject({ available: false, issue: 'This product is no longer available' });
    expect(byProduct(ids.mat).available).toBe(true);
    expect(cart.subtotal).toBe('5752.50'); // only 5 x 1150.50
  });

  it('uses the current database price, so a price change is reflected immediately', async () => {
    await prisma.product.update({ where: { id: ids.mat }, data: { price: 2000 } });
    const cart = (await as(alice, http().get('/api/cart'))).body.data;
    expect(cart.items.find((i: { productId: string }) => i.productId === ids.mat).unitPrice).toBe('2000.00');
    expect(cart.subtotal).toBe('10000.00');
  });

  it('removes a line (and a second removal is 404)', async () => {
    const cart = (await as(alice, http().get('/api/cart'))).body.data;
    const line = cart.items.find((i: { productId: string }) => i.productId === ids.cable);
    const res = await as(alice, http().delete(`/api/cart/${line.id}`));
    expect(res.status).toBe(200);
    expect(res.body.data.items.find((i: { id: string }) => i.id === line.id)).toBeUndefined();
    expect((await as(alice, http().delete(`/api/cart/${line.id}`))).status).toBe(404);
    expect((await as(alice, http().delete('/api/cart/not-a-uuid'))).status).toBe(400);
  });
});

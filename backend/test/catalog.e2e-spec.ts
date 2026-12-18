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
const RUN = randomUUID().slice(0, 8); // makes every name/slug in this run unique

describe('Categories and products (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let adminCookie: string;
  let customerCookie: string;
  const emails: string[] = [];
  const http = () => request(app.getHttpServer());
  const asAdmin = (req: request.Test) => req.set('Cookie', adminCookie);

  async function signIn(email: string): Promise<string> {
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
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
    const adminEmail = `e2e-admin-${RUN}@zentro-test.example`;
    const customerEmail = `e2e-cust-${RUN}@zentro-test.example`;
    emails.push(adminEmail, customerEmail);
    await prisma.user.create({ data: { name: 'E2E Admin', email: adminEmail, password: hash, role: 'ADMIN' } });
    await prisma.user.create({ data: { name: 'E2E Customer', email: customerEmail, password: hash } });
    adminCookie = await signIn(adminEmail);
    customerCookie = await signIn(customerEmail);
  });

  afterAll(async () => {
    // Remove only what this run created (identified by the unique RUN marker).
    const products = await prisma.product.findMany({ where: { name: { contains: RUN } }, select: { id: true } });
    const ids = products.map((p) => p.id);
    await prisma.order.deleteMany({ where: { user: { email: { in: emails } } } });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  const category: { id?: string; slug?: string } = {};
  const productIds: string[] = [];

  describe('admin category management', () => {
    it('blocks anonymous (401) and customers (403)', async () => {
      const body = { name: `Cat ${RUN}` };
      expect((await http().post('/api/admin/categories').send(body)).status).toBe(401);
      expect((await http().post('/api/admin/categories').set('Cookie', customerCookie).send(body)).status).toBe(403);
    });

    it('creates a category with a generated slug', async () => {
      const res = await asAdmin(http().post('/api/admin/categories')).send({ name: `Cat ${RUN}`, description: 'Test' });
      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe(`cat-${RUN}`);
      category.id = res.body.data.id;
      category.slug = res.body.data.slug;
    });

    it('rejects a duplicate name, ignoring case (409)', async () => {
      const res = await asAdmin(http().post('/api/admin/categories')).send({ name: `CAT ${RUN}` });
      expect(res.status).toBe(409);
    });

    it('gives a different name with the same slug a numbered slug', async () => {
      const res = await asAdmin(http().post('/api/admin/categories')).send({ name: `Cat-${RUN}` });
      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe(`cat-${RUN}-2`);
    });

    it('rejects unknown fields such as slug (400)', async () => {
      const res = await asAdmin(http().post('/api/admin/categories')).send({ name: `Other ${RUN}`, slug: 'hacked' });
      expect(res.status).toBe(400);
    });

    it('updates a category and keeps its slug', async () => {
      const res = await asAdmin(http().patch(`/api/admin/categories/${category.id}`)).send({ description: 'Updated' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ description: 'Updated', slug: category.slug });
    });

    it('lists categories publicly with product counts', async () => {
      const res = await http().get('/api/categories');
      expect(res.status).toBe(200);
      const mine = res.body.data.find((c: { id: string }) => c.id === category.id);
      expect(mine).toMatchObject({ name: `Cat ${RUN}`, _count: { products: 0 } });
    });
  });

  describe('admin product management', () => {
    const base = () => ({
      name: `Phone ${RUN}`,
      description: 'A test phone',
      price: 1000,
      compareAtPrice: 1500,
      stock: 10,
      categoryId: category.id,
    });

    it('blocks anonymous (401) and customers (403)', async () => {
      expect((await http().post('/api/admin/products').send(base())).status).toBe(401);
      expect((await http().post('/api/admin/products').set('Cookie', customerCookie).send(base())).status).toBe(403);
      expect((await http().get('/api/admin/products').set('Cookie', customerCookie)).status).toBe(403);
      expect((await http().delete(`/api/admin/products/${randomUUID()}`).set('Cookie', customerCookie)).status).toBe(403);
    });

    it('creates a product with a generated slug', async () => {
      const res = await asAdmin(http().post('/api/admin/products')).send(base());
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ slug: `phone-${RUN}`, stock: 10, isActive: true });
      expect(Number(res.body.data.price)).toBe(1000);
      expect(res.body.data.category.slug).toBe(category.slug);
      productIds.push(res.body.data.id);
    });

    it.each([
      ['compareAtPrice not above price', { compareAtPrice: 900 }],
      ['negative stock', { stock: -1 }],
      ['fractional stock', { stock: 1.5 }],
      ['negative price', { price: -5 }],
      ['price with 3 decimals', { price: 10.123 }],
      ['unknown category', { categoryId: randomUUID() }],
      ['non-uuid category', { categoryId: 'nope' }],
      ['client-supplied slug', { slug: 'x' }],
    ])('rejects %s (400)', async (_label, override) => {
      const res = await asAdmin(http().post('/api/admin/products')).send({ ...base(), name: `Bad ${RUN}`, ...override });
      expect(res.status).toBe(400);
    });

    it('updates inventory and price', async () => {
      const res = await asAdmin(http().patch(`/api/admin/products/${productIds[0]}`)).send({ stock: 3, price: 1200 });
      expect(res.status).toBe(200);
      expect(res.body.data.stock).toBe(3);
      expect(Number(res.body.data.price)).toBe(1200);
    });

    it('validates a price change against the stored compareAtPrice (400)', async () => {
      const res = await asAdmin(http().patch(`/api/admin/products/${productIds[0]}`)).send({ price: 1500 });
      expect(res.status).toBe(400);
    });

    it('creates more products for the listing tests', async () => {
      const specs = [
        { name: `Cheap Case ${RUN}`, price: 200, stock: 50 },
        { name: `Mid Cable ${RUN}`, price: 600, stock: 0 },
        { name: `Hidden Gadget ${RUN}`, price: 700, stock: 5, isActive: false },
      ];
      for (const s of specs) {
        const res = await asAdmin(http().post('/api/admin/products')).send({
          description: `Searchable zebra-${RUN} item`,
          categoryId: category.id,
          ...s,
        });
        expect(res.status).toBe(201);
        productIds.push(res.body.data.id);
      }
    });
  });

  describe('public catalogue', () => {
    const list = (qs: string) => http().get(`/api/products?category=${category.slug}&${qs}`);
    const names = (res: request.Response) => res.body.data.map((p: { name: string }) => p.name);

    it('hides inactive products', async () => {
      const res = await list('limit=50');
      expect(res.status).toBe(200);
      expect(names(res)).not.toContain(`Hidden Gadget ${RUN}`);
      expect(res.body.meta).toMatchObject({ total: 3, page: 1 });
    });

    it('sorts by price ascending and descending', async () => {
      const asc = await list('sort=price-asc');
      expect(asc.body.data.map((p: { price: string }) => Number(p.price))).toEqual([200, 600, 1200]);
      const desc = await list('sort=price-desc');
      expect(desc.body.data.map((p: { price: string }) => Number(p.price))).toEqual([1200, 600, 200]);
    });

    it('onSale=true returns only products with an original price', async () => {
      const res = await list('onSale=true');
      expect(res.status).toBe(200);
      expect(names(res)).toEqual([`Phone ${RUN}`]);
      expect(res.body.data.every((p: { compareAtPrice: string | null }) => p.compareAtPrice !== null)).toBe(true);
      // onSale=false means "no filter"
      expect((await list('onSale=false')).body.meta.total).toBe(3);
      expect((await list('onSale=maybe')).status).toBe(400);
    });

    it('filters by price range', async () => {
      const res = await list('minPrice=300&maxPrice=700');
      expect(names(res)).toEqual([`Mid Cable ${RUN}`]);
    });

    it('searches name and description, case-insensitively', async () => {
      expect(names(await list('q=CHEAP%20case'))).toEqual([`Cheap Case ${RUN}`]);
      expect((await list(`q=ZEBRA-${RUN}`)).body.meta.total).toBe(2);
    });

    it('treats search text as data, not SQL or wildcards', async () => {
      const sql = await list(`q=${encodeURIComponent("'; DROP TABLE \"Product\"; --")}`);
      expect(sql.status).toBe(200);
      expect(sql.body.meta.total).toBe(0);
      expect((await list('q=%25')).body.meta.total).toBe(0);
    });

    it('paginates with accurate meta', async () => {
      const p1 = await list('sort=price-asc&limit=2&page=1');
      expect(p1.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
      expect(p1.body.data).toHaveLength(2);
      const p2 = await list('sort=price-asc&limit=2&page=2');
      expect(p2.body.data).toHaveLength(1);
      expect(names(p2)).toEqual([`Phone ${RUN}`]);
    });

    it.each(['limit=1000', 'limit=0', 'page=0', 'sort=hacker', 'minPrice=abc', 'minPrice=500&maxPrice=100', 'unknown=1'])(
      'rejects bad query "%s" (400)',
      async (qs) => {
        expect((await list(qs)).status).toBe(400);
      },
    );

    it('reports counts in /categories for active products only', async () => {
      const res = await http().get('/api/categories');
      const mine = res.body.data.find((c: { id: string }) => c.id === category.id);
      expect(mine._count.products).toBe(3);
    });

    it('gets a product by slug and by id, with stock', async () => {
      const bySlug = await http().get(`/api/products/slug/phone-${RUN}`);
      expect(bySlug.status).toBe(200);
      expect(bySlug.body.data).toMatchObject({ id: productIds[0], stock: 3 });
      expect(bySlug.body.data.images).toEqual([]);
      const byId = await http().get(`/api/products/${productIds[0]}`);
      expect(byId.body.data.slug).toBe(`phone-${RUN}`);
    });

    it('returns 404 for unknown and inactive products, 400 for a bad id', async () => {
      expect((await http().get(`/api/products/${randomUUID()}`)).status).toBe(404);
      expect((await http().get('/api/products/slug/does-not-exist')).status).toBe(404);
      expect((await http().get(`/api/products/${productIds[3]}`)).status).toBe(404); // inactive
      expect((await http().get('/api/products/not-a-uuid')).status).toBe(400);
    });

    it('lets admins see inactive products and filter by isActive', async () => {
      const all = await asAdmin(http().get(`/api/admin/products?category=${category.slug}&limit=50`));
      expect(all.body.meta.total).toBe(4);
      const inactive = await asAdmin(http().get(`/api/admin/products?category=${category.slug}&isActive=false`));
      expect(names(inactive)).toEqual([`Hidden Gadget ${RUN}`]);
      expect((await asAdmin(http().get(`/api/admin/products/${productIds[3]}`))).status).toBe(200);
    });
  });

  describe('deleting', () => {
    it('refuses to delete a category that still has products (409)', async () => {
      const res = await asAdmin(http().delete(`/api/admin/categories/${category.id}`));
      expect(res.status).toBe(409);
    });

    it('hard-deletes a product that was never ordered', async () => {
      const res = await asAdmin(http().delete(`/api/admin/products/${productIds[1]}`));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ deleted: true, deactivated: false });
      expect((await http().get(`/api/products/${productIds[1]}`)).status).toBe(404);
    });

    it('deactivates (not deletes) a product that is part of an order', async () => {
      const user = await prisma.user.findUniqueOrThrow({ where: { email: emails[1] } });
      await prisma.order.create({
        data: {
          userId: user.id,
          orderNumber: `E2E-${RUN}`,
          subtotal: 1200,
          shippingFee: 0,
          total: 1200,
          shippingAddressSnapshot: {},
          items: { create: [{ productId: productIds[0], productName: 'Phone', productPrice: 1200, quantity: 1, subtotal: 1200 }] },
        },
      });
      const res = await asAdmin(http().delete(`/api/admin/products/${productIds[0]}`));
      expect(res.body.data).toMatchObject({ deleted: false, deactivated: true });
      expect((await http().get(`/api/products/${productIds[0]}`)).status).toBe(404); // hidden from shoppers
      const still = await prisma.product.findUnique({ where: { id: productIds[0] } });
      expect(still?.isActive).toBe(false); // but kept in the database
    });

    it('deletes an empty category after its products are gone', async () => {
      const second = await asAdmin(http().post('/api/admin/categories')).send({ name: `Empty ${RUN}` });
      const res = await asAdmin(http().delete(`/api/admin/categories/${second.body.data.id}`));
      expect(res.status).toBe(204);
    });
  });
});

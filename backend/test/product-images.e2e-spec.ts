import 'dotenv/config';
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
import { StorageService } from '../src/storage/storage.service.js';

const PASSWORD = 'correct-horse-battery-1';
const RUN = randomUUID().slice(0, 8);
const FAKE_BASE = 'https://fake-storage.test/';

// A real 1x1 PNG, and minimal buffers that carry only the JPEG / WebP signature.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);

/** In-memory stand-in so these tests need no Supabase key and never touch the real bucket. */
class FakeStorage {
  objects = new Map<string, Buffer>();
  isConfigured = true;
  async upload(path: string, body: Buffer) {
    this.objects.set(path, body);
    return `${FAKE_BASE}${path}`;
  }
  async remove(paths: string[]) {
    paths.forEach((p) => this.objects.delete(p));
  }
  publicUrl(path: string) {
    return `${FAKE_BASE}${path}`;
  }
  pathFromPublicUrl(url: string) {
    return url.startsWith(FAKE_BASE) ? url.slice(FAKE_BASE.length) : null;
  }
}

describe('Product images (e2e, fake storage)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: FakeStorage;
  let adminCookie: string;
  let customerCookie: string;
  let productId: string;
  const emails: string[] = [];
  const http = () => request(app.getHttpServer());
  const url = (suffix = '') => `/api/admin/products/${productId}/images${suffix}`;
  const asAdmin = (r: request.Test) => r.set('Cookie', adminCookie);

  async function signIn(email: string) {
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  }

  beforeAll(async () => {
    storage = new FakeStorage();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hash = await bcrypt.hash(PASSWORD, 4);
    const adminEmail = `e2e-imgadmin-${RUN}@zentro-test.example`;
    const customerEmail = `e2e-imgcust-${RUN}@zentro-test.example`;
    emails.push(adminEmail, customerEmail);
    await prisma.user.create({ data: { name: 'Img Admin', email: adminEmail, password: hash, role: 'ADMIN' } });
    await prisma.user.create({ data: { name: 'Img Cust', email: customerEmail, password: hash } });
    adminCookie = await signIn(adminEmail);
    customerCookie = await signIn(customerEmail);

    const category = await prisma.category.create({ data: { name: `ImgCat ${RUN}`, slug: `imgcat-${RUN}` } });
    const product = await prisma.product.create({
      data: { name: `ImgProduct ${RUN}`, slug: `imgproduct-${RUN}`, description: 'x', price: 100, stock: 1, categoryId: category.id },
    });
    productId = product.id;
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { name: { contains: RUN } } }); // images cascade
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  const upload = (buf: Buffer, filename: string, contentType: string, cookie = adminCookie) =>
    http().post(url()).set('Cookie', cookie).attach('file', buf, { filename, contentType });

  it('blocks anonymous (401) and customers (403) on every image route', async () => {
    const imageId = randomUUID();
    expect((await http().post(url()).attach('file', PNG, { filename: 'a.png', contentType: 'image/png' })).status).toBe(401);
    expect((await upload(PNG, 'a.png', 'image/png', customerCookie)).status).toBe(403);
    expect((await http().patch(url('/order')).set('Cookie', customerCookie).send({ imageIds: [imageId] })).status).toBe(403);
    expect((await http().delete(url(`/${imageId}`)).set('Cookie', customerCookie)).status).toBe(403);
    expect(storage.objects.size).toBe(0); // nothing was stored for the blocked attempts
  });

  it('uploads a PNG: generated path, public URL, saved row', async () => {
    const res = await upload(PNG, 'My Holiday Photo.png', 'image/png');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ productId, sortOrder: 0 });
    expect(res.body.data.url).toMatch(new RegExp(`^${FAKE_BASE}products/${productId}/[0-9a-f-]{36}\\.png$`));
    expect(res.body.data.url).not.toContain('Holiday'); // client file name is never used
    expect(storage.objects.size).toBe(1);
  });

  it('appends further uploads in order', async () => {
    const res = await upload(JPEG, 'b.jpeg', 'image/jpeg');
    expect(res.status).toBe(201);
    expect(res.body.data.sortOrder).toBe(1);
    expect(res.body.data.url).toMatch(/\.jpg$/);
  });

  it('shows images, ordered, on the public product endpoint', async () => {
    const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    const res = await http().get(`/api/products/slug/${product.slug}`);
    expect(res.body.data.images.map((i: { sortOrder: number }) => i.sortOrder)).toEqual([0, 1]);
  });

  describe('rejects bad uploads', () => {
    const cases: [string, Buffer, string, string, number][] = [
      ['an SVG (can carry scripts)', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.svg', 'image/svg+xml', 400],
      ['a GIF', Buffer.from('GIF89a......'), 'x.gif', 'image/gif', 400],
      ['HTML disguised as a PNG', Buffer.from('<html><script>alert(1)</script></html>'), 'x.png', 'image/png', 400],
      ['a PNG named .jpg', PNG, 'x.jpg', 'image/png', 400],
      ['a PNG declared as image/jpeg', PNG, 'x.jpg', 'image/jpeg', 400],
      ['a double extension', JPEG, 'x.jpg.php', 'image/jpeg', 400],
      ['an empty file', Buffer.alloc(0), 'x.png', 'image/png', 400],
      ['a file over 5 MB', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'x.png', 'image/png', 413],
    ];
    it.each(cases)('%s', async (_label, buf, name, type, status) => {
      const before = storage.objects.size;
      const res = await upload(buf, name, type);
      expect(res.status).toBe(status);
      expect(storage.objects.size).toBe(before); // nothing stored
    });

    it('a request without a file (400)', async () => {
      expect((await http().post(url()).set('Cookie', adminCookie).send({})).status).toBe(400);
    });

    it('two files in one request (400)', async () => {
      const res = await http().post(url()).set('Cookie', adminCookie)
        .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' })
        .attach('file', PNG, { filename: 'b.png', contentType: 'image/png' });
      expect(res.status).toBe(400);
    });

    it('an unknown product (404) and a non-uuid product id (400)', async () => {
      const unknown = await http().post(`/api/admin/products/${randomUUID()}/images`).set('Cookie', adminCookie)
        .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
      expect(unknown.status).toBe(404);
      const bad = await http().post('/api/admin/products/nope/images').set('Cookie', adminCookie)
        .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' });
      expect(bad.status).toBe(400);
    });
  });

  it('reorders images, and rejects incomplete or foreign id lists', async () => {
    const [a, b] = await prisma.productImage.findMany({ where: { productId }, orderBy: { sortOrder: 'asc' } });
    const ok = await asAdmin(http().patch(url('/order'))).send({ imageIds: [b.id, a.id] });
    expect(ok.status).toBe(200);
    expect(ok.body.data.map((i: { id: string }) => i.id)).toEqual([b.id, a.id]);

    expect((await asAdmin(http().patch(url('/order'))).send({ imageIds: [a.id] })).status).toBe(400);
    expect((await asAdmin(http().patch(url('/order'))).send({ imageIds: [a.id, randomUUID()] })).status).toBe(400);
    expect((await asAdmin(http().patch(url('/order'))).send({ imageIds: [a.id, a.id] })).status).toBe(400);
    expect((await asAdmin(http().patch(url('/order'))).send({ imageIds: [] })).status).toBe(400);
  });

  it('enforces the 8-image limit (409)', async () => {
    let count = await prisma.productImage.count({ where: { productId } });
    while (count < 8) {
      expect((await upload(PNG, 'x.png', 'image/png')).status).toBe(201);
      count++;
    }
    const res = await upload(PNG, 'x.png', 'image/png');
    expect(res.status).toBe(409);
    expect(await prisma.productImage.count({ where: { productId } })).toBe(8);
  });

  it("cannot delete another product's image through this product's URL (404)", async () => {
    const other = await prisma.product.create({
      data: { name: `ImgOther ${RUN}`, slug: `imgother-${RUN}`, description: 'x', price: 1, stock: 1, categoryId: (await prisma.category.findFirstOrThrow({ where: { name: `ImgCat ${RUN}` } })).id },
    });
    const foreign = await prisma.productImage.findFirstOrThrow({ where: { productId } });
    const res = await asAdmin(http().delete(`/api/admin/products/${other.id}/images/${foreign.id}`));
    expect(res.status).toBe(404);
    expect(await prisma.productImage.findUnique({ where: { id: foreign.id } })).not.toBeNull();
  });

  it('deletes an image: row and stored file are both gone', async () => {
    const image = await prisma.productImage.findFirstOrThrow({ where: { productId } });
    const path = storage.pathFromPublicUrl(image.url)!;
    expect(storage.objects.has(path)).toBe(true);
    const res = await asAdmin(http().delete(url(`/${image.id}`)));
    expect(res.status).toBe(204);
    expect(storage.objects.has(path)).toBe(false);
    expect(await prisma.productImage.findUnique({ where: { id: image.id } })).toBeNull();
    expect((await asAdmin(http().delete(url(`/${image.id}`)))).status).toBe(404);
  });

  it('removes stored files when a never-ordered product is deleted', async () => {
    expect(storage.objects.size).toBeGreaterThan(0);
    const res = await asAdmin(http().delete(`/api/admin/products/${productId}`));
    expect(res.body.data).toMatchObject({ deleted: true });
    expect([...storage.objects.keys()].filter((k) => k.startsWith(`products/${productId}/`))).toEqual([]);
  });
});

// Runs against the REAL Supabase bucket, only when a real service-role key is configured in backend/.env.
const hasRealStorage =
  /^https:\/\/[^/]+\.supabase\.co/.test(process.env.SUPABASE_URL ?? '') &&
  !['', 'change-me'].includes((process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim());

describe.runIf(hasRealStorage)('Product images (e2e, REAL Supabase Storage)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  let productId: string;
  const email = `e2e-realimg-${RUN}@zentro-test.example`;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.create({ data: { name: 'Real Img Admin', email, password: await bcrypt.hash(PASSWORD, 4), role: 'ADMIN' } });
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD });
    cookie = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const category = await prisma.category.create({ data: { name: `RealCat ${RUN}`, slug: `realcat-${RUN}` } });
    productId = (
      await prisma.product.create({
        data: { name: `RealProduct ${RUN}`, slug: `realproduct-${RUN}`, description: 'x', price: 1, stock: 1, categoryId: category.id },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.category.deleteMany({ where: { name: { contains: RUN } } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  it('uploads, serves publicly, then deletes the file', async () => {
    const up = await http().post(`/api/admin/products/${productId}/images`).set('Cookie', cookie)
      .attach('file', PNG, { filename: 'real.png', contentType: 'image/png' });
    expect(up.status).toBe(201);
    const { url, id } = up.body.data as { url: string; id: string };
    expect(url).toContain('/storage/v1/object/public/product-images/products/');

    const served = await fetch(url);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/png');

    const del = await http().delete(`/api/admin/products/${productId}/images/${id}`).set('Cookie', cookie);
    expect(del.status).toBe(204);
    expect((await fetch(url)).status).toBeGreaterThanOrEqual(400); // file really removed
  });
});

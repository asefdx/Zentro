import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { StorageService } from '../../storage/storage.service.js';
import { ProductImagesService } from './product-images.service.js';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(20),
]);
const file = { originalname: 'a.png', mimetype: 'image/png', size: PNG.length, buffer: PNG };

function setup() {
  const prisma = {
    product: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
    productImage: {
      aggregate: vi.fn().mockResolvedValue({ _count: 0, _max: { sortOrder: null } }),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'i1', ...data })),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      delete: vi.fn(),
      update: vi.fn().mockImplementation((args) => args),
    },
    $transaction: vi.fn().mockResolvedValue([]),
  };
  const storage = {
    upload: vi.fn().mockResolvedValue('https://x.supabase.co/storage/v1/object/public/product-images/products/p1/a.png'),
    remove: vi.fn().mockResolvedValue(undefined),
    pathFromPublicUrl: vi.fn().mockReturnValue('products/p1/a.png'),
  };
  const service = new ProductImagesService(
    prisma as unknown as PrismaService,
    storage as unknown as StorageService,
  );
  return { prisma, storage, service };
}

describe('ProductImagesService.upload', () => {
  it('stores the file under a generated path (never the client file name) and appends it last', async () => {
    const { prisma, storage, service } = setup();
    prisma.productImage.aggregate.mockResolvedValue({ _count: 2, _max: { sortOrder: 1 } });
    const image = await service.upload('p1', { ...file, originalname: '../../evil name.png' });
    const [path, , contentType] = storage.upload.mock.calls[0];
    expect(path).toMatch(/^products\/p1\/[0-9a-f-]{36}\.png$/);
    expect(contentType).toBe('image/png');
    expect(image).toMatchObject({ productId: 'p1', sortOrder: 2 });
  });

  it('404s for an unknown product before touching storage', async () => {
    const { prisma, storage, service } = setup();
    prisma.product.findUnique.mockResolvedValue(null);
    await expect(service.upload('p1', file)).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('rejects an invalid file before uploading', async () => {
    const { storage, service } = setup();
    await expect(service.upload('p1', { ...file, mimetype: 'image/gif' })).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('refuses a 9th image (409) before uploading', async () => {
    const { prisma, storage, service } = setup();
    prisma.productImage.aggregate.mockResolvedValue({ _count: 8, _max: { sortOrder: 7 } });
    await expect(service.upload('p1', file)).rejects.toBeInstanceOf(ConflictException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('removes the stored file again if saving the database row fails', async () => {
    const { prisma, storage, service } = setup();
    prisma.productImage.create.mockRejectedValue(new Error('db down'));
    await expect(service.upload('p1', file)).rejects.toThrow('db down');
    expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0][0]]);
  });
});

describe('ProductImagesService.remove', () => {
  it('deletes the row and the stored file', async () => {
    const { prisma, storage, service } = setup();
    prisma.productImage.findFirst.mockResolvedValue({ id: 'i1', productId: 'p1', url: 'u' });
    await service.remove('p1', 'i1');
    expect(prisma.productImage.delete).toHaveBeenCalledWith({ where: { id: 'i1' } });
    expect(storage.remove).toHaveBeenCalledWith(['products/p1/a.png']);
  });

  it("404s when the image belongs to a different product", async () => {
    const { prisma, service } = setup();
    prisma.productImage.findFirst.mockResolvedValue(null);
    await expect(service.remove('p1', 'i-other')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.productImage.findFirst).toHaveBeenCalledWith({ where: { id: 'i-other', productId: 'p1' } });
    expect(prisma.productImage.delete).not.toHaveBeenCalled();
  });

  it('does not try to remove files that are not in our bucket', async () => {
    const { prisma, storage, service } = setup();
    prisma.productImage.findFirst.mockResolvedValue({ id: 'i1', productId: 'p1', url: 'https://elsewhere/x.jpg' });
    storage.pathFromPublicUrl.mockReturnValue(null);
    await service.remove('p1', 'i1');
    expect(storage.remove).not.toHaveBeenCalled();
  });
});

describe('ProductImagesService.reorder', () => {
  it('rewrites sortOrder in the given order', async () => {
    const { prisma, service } = setup();
    prisma.productImage.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    await service.reorder('p1', ['b', 'a']);
    expect(prisma.productImage.update).toHaveBeenCalledWith({ where: { id: 'b' }, data: { sortOrder: 0 } });
    expect(prisma.productImage.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { sortOrder: 1 } });
  });

  it.each([
    ['a missing id', ['a']],
    ['an unknown id', ['a', 'zzz']],
    ['a repeated id', ['a', 'a']],
  ])('rejects %s', async (_l, ids) => {
    const { prisma, service } = setup();
    prisma.productImage.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    await expect(service.reorder('p1', ids)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

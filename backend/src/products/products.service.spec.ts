import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StorageService } from '../storage/storage.service.js';
import { ProductsService } from './products.service.js';

function setup() {
  const prisma = {
    product: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    category: { findUnique: vi.fn() },
    orderItem: { count: vi.fn() },
    productImage: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(),
  };
  const storage = { pathFromPublicUrl: vi.fn(), remove: vi.fn() };
  const service = new ProductsService(
    prisma as unknown as PrismaService,
    storage as unknown as StorageService,
  );
  return { prisma, storage, service };
}

describe('ProductsService.assertAvailable', () => {
  it('returns the product when stock is enough', async () => {
    const { prisma, service } = setup();
    prisma.product.findFirst.mockResolvedValue({ id: 'p', name: 'Mat', price: 100, stock: 5 });
    await expect(service.assertAvailable('p', 5)).resolves.toMatchObject({ id: 'p' });
  });

  it('throws NotFound for a missing or inactive product', async () => {
    const { prisma, service } = setup();
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.assertAvailable('p', 1)).rejects.toBeInstanceOf(NotFoundException);
    // Only active products may be looked up.
    expect(prisma.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'p', isActive: true } }),
    );
  });

  it('throws Conflict when stock is too low, with a clear message', async () => {
    const { prisma, service } = setup();
    prisma.product.findFirst.mockResolvedValue({ id: 'p', name: 'Mat', price: 100, stock: 2 });
    await expect(service.assertAvailable('p', 3)).rejects.toThrow('Only 2 of Mat left in stock');
  });

  it('says out of stock when stock is 0', async () => {
    const { prisma, service } = setup();
    prisma.product.findFirst.mockResolvedValue({ id: 'p', name: 'Mat', price: 100, stock: 0 });
    await expect(service.assertAvailable('p', 1)).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects quantity below 1', async () => {
    const { prisma, service } = setup();
    prisma.product.findFirst.mockResolvedValue({ id: 'p', name: 'Mat', price: 100, stock: 2 });
    await expect(service.assertAvailable('p', 0)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ProductsService.remove', () => {
  const existing = { id: 'p', isActive: true };

  it('hard-deletes a product that was never ordered', async () => {
    const { prisma, service } = setup();
    prisma.product.findUnique.mockResolvedValue(existing);
    prisma.orderItem.count.mockResolvedValue(0);
    await expect(service.remove('p')).resolves.toEqual({ id: 'p', deleted: true, deactivated: false });
    expect(prisma.product.delete).toHaveBeenCalledWith({ where: { id: 'p' } });
  });

  it('deactivates a product that appears in past orders', async () => {
    const { prisma, service } = setup();
    prisma.product.findUnique.mockResolvedValue(existing);
    prisma.orderItem.count.mockResolvedValue(3);
    await expect(service.remove('p')).resolves.toEqual({ id: 'p', deleted: false, deactivated: true });
    expect(prisma.product.delete).not.toHaveBeenCalled();
    expect(prisma.product.update).toHaveBeenCalledWith({ where: { id: 'p' }, data: { isActive: false } });
  });
});

describe('ProductsService.update price validation', () => {
  it('rejects a new price that is not below the stored compareAtPrice', async () => {
    const { prisma, service } = setup();
    prisma.product.findUnique.mockResolvedValue({ id: 'p', price: 100, compareAtPrice: 150 });
    await expect(service.update('p', { price: 150 })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.product.update).not.toHaveBeenCalled();
  });
});

describe('ProductsService.list', () => {
  it('onSale=true only asks for products that have a compareAtPrice', async () => {
    const { service, prisma } = setup();
    prisma.$transaction.mockResolvedValue([0, []]);
    await service.findAllPublic({ page: 1, limit: 12, sort: 'newest', onSale: true });
    expect(prisma.product.count).toHaveBeenCalledWith({
      where: { isActive: true, compareAtPrice: { not: null } },
    });
  });

  it('without onSale (or with false) there is no compareAtPrice condition', async () => {
    const { service, prisma } = setup();
    prisma.$transaction.mockResolvedValue([0, []]);
    await service.findAllPublic({ page: 1, limit: 12, sort: 'newest', onSale: false });
    expect(prisma.product.count).toHaveBeenCalledWith({ where: { isActive: true } });
  });

  it('rejects minPrice greater than maxPrice', async () => {
    const { service } = setup();
    await expect(
      service.findAllPublic({ page: 1, limit: 12, sort: 'newest', minPrice: 500, maxPrice: 100 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

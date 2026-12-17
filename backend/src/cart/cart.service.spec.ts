import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ProductsService } from '../products/products.service.js';
import { CartService } from './cart.service.js';

const D = (n: number | string) => new Prisma.Decimal(n);

function row(over: Record<string, unknown> = {}, productOver: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    userId: 'u1',
    productId: 'p1',
    quantity: 2,
    product: {
      id: 'p1',
      name: 'Mat',
      slug: 'mat',
      price: D('1150.00'),
      compareAtPrice: D('1500.00'),
      stock: 10,
      isActive: true,
      images: [{ url: 'https://img/1.jpg' }],
      ...productOver,
    },
    ...over,
  };
}

function setup() {
  const prisma = {
    cartItem: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };
  const products = { assertAvailable: vi.fn().mockResolvedValue({}) };
  const service = new CartService(
    prisma as unknown as PrismaService,
    products as unknown as ProductsService,
  );
  return { prisma, products, service };
}

describe('CartService.getCart', () => {
  it('computes unit price, line totals and subtotal on the server with exact decimals', async () => {
    const { prisma, service } = setup();
    prisma.cartItem.findMany.mockResolvedValue([
      row({ id: 'a', quantity: 3 }, { price: D('0.10') }),
      row({ id: 'b', quantity: 2 }, { price: D('1150.50') }),
    ]);
    const cart = await service.getCart('u1');
    expect(cart.items.map((i) => i.lineTotal)).toEqual(['0.30', '2301.00']); // 3 x 0.10 is exactly 0.30
    expect(cart.subtotal).toBe('2301.30');
    expect(cart.totalItems).toBe(5);
    expect(cart.hasIssues).toBe(false);
    expect(cart.items[1]).toMatchObject({ unitPrice: '1150.50', available: true, issue: null });
  });

  it('is empty for a new user', async () => {
    const { service } = setup();
    expect(await service.getCart('u1')).toEqual({ items: [], totalItems: 0, subtotal: '0.00', hasIssues: false });
  });

  it('flags inactive and understocked lines and leaves them out of the subtotal', async () => {
    const { prisma, service } = setup();
    prisma.cartItem.findMany.mockResolvedValue([
      row({ id: 'ok', quantity: 1 }),
      row({ id: 'gone', quantity: 1 }, { isActive: false }),
      row({ id: 'low', quantity: 5 }, { stock: 2 }),
      row({ id: 'zero', quantity: 1 }, { stock: 0 }),
    ]);
    const cart = await service.getCart('u1');
    expect(cart.subtotal).toBe('1150.00');
    expect(cart.hasIssues).toBe(true);
    expect(cart.items.map((i) => i.issue)).toEqual([
      null,
      'This product is no longer available',
      'Only 2 left in stock',
      'Out of stock',
    ]);
  });
});

describe('CartService.addItem', () => {
  it('adds a new line after checking stock for the requested quantity', async () => {
    const { prisma, products, service } = setup();
    await service.addItem('u1', { productId: 'p1', quantity: 2 });
    expect(products.assertAvailable).toHaveBeenCalledWith('p1', 2);
    expect(prisma.cartItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId: 'u1', productId: 'p1', quantity: 2 },
        update: { quantity: 2 },
      }),
    );
  });

  it('adds to an existing line and checks stock for the combined quantity', async () => {
    const { prisma, products, service } = setup();
    prisma.cartItem.findUnique.mockResolvedValue({ quantity: 4 });
    await service.addItem('u1', { productId: 'p1', quantity: 3 });
    expect(products.assertAvailable).toHaveBeenCalledWith('p1', 7);
    expect(prisma.cartItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { quantity: 7 } }),
    );
  });

  it('does not write when stock or product validation fails', async () => {
    const { prisma, products, service } = setup();
    products.assertAvailable.mockRejectedValue(new ConflictException('Only 1 left'));
    await expect(service.addItem('u1', { productId: 'p1', quantity: 5 })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.cartItem.upsert).not.toHaveBeenCalled();
  });
});

describe('CartService.updateQuantity / removeItem', () => {
  it("treats another user's item as not found and never touches it", async () => {
    const { prisma, service } = setup();
    prisma.cartItem.findFirst.mockResolvedValue(null);
    await expect(service.updateQuantity('u1', 'other', 2)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeItem('u1', 'other')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.cartItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'other', userId: 'u1' } }),
    );
    expect(prisma.cartItem.update).not.toHaveBeenCalled();
    expect(prisma.cartItem.delete).not.toHaveBeenCalled();
  });

  it('checks stock before changing the quantity', async () => {
    const { prisma, products, service } = setup();
    prisma.cartItem.findFirst.mockResolvedValue({ id: 'i1', productId: 'p1' });
    await service.updateQuantity('u1', 'i1', 6);
    expect(products.assertAvailable).toHaveBeenCalledWith('p1', 6);
    expect(prisma.cartItem.update).toHaveBeenCalledWith({ where: { id: 'i1' }, data: { quantity: 6 } });
  });
});

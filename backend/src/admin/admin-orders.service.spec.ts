import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { OrdersService } from '../orders/orders.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminOrdersService, searchConditions } from './admin-orders.service.js';

const dec = (v: string) => new Prisma.Decimal(v);

function dbOrder(status: string) {
  return {
    id: 'o1',
    orderNumber: 'ZEN-1',
    orderStatus: status,
    paymentMethod: 'COD',
    paymentStatus: 'UNPAID',
    subtotal: dec('100'),
    shippingFee: dec('60'),
    total: dec('160'),
    shippingAddressSnapshot: { recipientName: 'Rahim' },
    createdAt: new Date(),
    updatedAt: new Date(),
    items: [{ id: 'i1', productId: 'p1', productName: 'Mat', productPrice: dec('100'), quantity: 1, subtotal: dec('100') }],
    user: { id: 'u1', name: 'Rahim', email: 'r@x.test', phone: null },
  };
}

function setup() {
  const prisma = { order: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() }, $transaction: vi.fn() };
  const orders = { changeStatus: vi.fn() };
  const service = new AdminOrdersService(prisma as unknown as PrismaService, orders as unknown as OrdersService);
  return { prisma, orders, service };
}

describe('AdminOrdersService', () => {
  it('detail has the customer and only the valid next statuses', async () => {
    const { prisma, service } = setup();
    prisma.order.findUnique.mockResolvedValue(dbOrder('PROCESSING'));
    const d = await service.findOne('o1');
    expect(d.customer.email).toBe('r@x.test');
    expect(d.nextStatuses).toEqual(['SHIPPED', 'CANCELLED']);
    expect(d.total).toBe('160.00');
    // The nested user must not leak into the order fields.
    expect((d as unknown as Record<string, unknown>).user).toBeUndefined();
  });

  it('final statuses offer no next status', async () => {
    const { prisma, service } = setup();
    prisma.order.findUnique.mockResolvedValue(dbOrder('DELIVERED'));
    expect((await service.findOne('o1')).nextStatuses).toEqual([]);
  });

  it('404 for an unknown order', async () => {
    const { prisma, service } = setup();
    prisma.order.findUnique.mockResolvedValue(null);
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('delegates the status change to OrdersService (one place for all rules) and returns the detail', async () => {
    const { prisma, orders, service } = setup();
    prisma.order.findUnique.mockResolvedValue(dbOrder('CONFIRMED'));
    await service.changeStatus('o1', 'CONFIRMED');
    expect(orders.changeStatus).toHaveBeenCalledWith('o1', 'CONFIRMED');
  });

  it('does not touch the database when OrdersService rejects the change', async () => {
    const { prisma, orders, service } = setup();
    orders.changeStatus.mockRejectedValue(new Error('invalid'));
    await expect(service.changeStatus('o1', 'DELIVERED')).rejects.toThrow('invalid');
    expect(prisma.order.findUnique).not.toHaveBeenCalled();
  });

  it('list combines status filter and search, newest first, and sums item quantities', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([1, [{ ...dbOrder('PENDING'), items: [{ quantity: 2 }, { quantity: 1 }] }]]);
    const { items } = await service.list({ page: 1, limit: 20, status: 'PENDING', q: 'rahim' });
    expect(items[0]).toMatchObject({ itemCount: 3, recipientName: 'Rahim', total: '160.00' });
    const args = prisma.order.findMany.mock.calls[0][0];
    expect(args.where.orderStatus).toBe('PENDING');
    expect(args.where.OR).toHaveLength(6);
    expect(args.orderBy[0]).toEqual({ createdAt: 'desc' });
  });
});

describe('searchConditions', () => {
  it('escapes LIKE wildcards so "%" and "_" are plain text', () => {
    expect(JSON.stringify(searchConditions('50%_off'))).toContain('50\\\\%\\\\_off');
  });
});

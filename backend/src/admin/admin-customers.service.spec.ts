import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminCustomersService } from './admin-customers.service.js';

const dec = (v: string) => new Prisma.Decimal(v);
const user = (id: string) => ({ id, name: id, email: `${id}@x.test`, phone: null, createdAt: new Date() });

function setup() {
  const prisma = {
    user: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    order: { groupBy: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  };
  return { prisma, service: new AdminCustomersService(prisma as unknown as PrismaService) };
}

describe('AdminCustomersService', () => {
  it('counts every order but sums only non-cancelled ones, per customer', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([2, [user('a'), user('b')]]);
    prisma.order.groupBy.mockResolvedValue([
      { userId: 'a', orderStatus: 'PENDING', _count: { _all: 2 }, _sum: { total: dec('300.50') } },
      { userId: 'a', orderStatus: 'CANCELLED', _count: { _all: 1 }, _sum: { total: dec('999') } },
      { userId: 'a', orderStatus: 'DELIVERED', _count: { _all: 1 }, _sum: { total: dec('100') } },
    ]);
    const { items, meta } = await service.list({ page: 1, limit: 20 });
    expect(meta.total).toBe(2);
    expect(items[0]).toMatchObject({ id: 'a', orderCount: 4, totalSpent: '400.50' });
    // A customer with no orders still appears, with zeros.
    expect(items[1]).toMatchObject({ id: 'b', orderCount: 0, totalSpent: '0.00' });
  });

  it('never selects the password and only lists CUSTOMER accounts', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([0, []]);
    await service.list({ page: 1, limit: 20, q: 'ra%' });
    const select = prisma.user.findMany.mock.calls[0][0].select;
    expect(select.password).toBeUndefined();
    expect(prisma.user.findMany.mock.calls[0][0].where.role).toBe('CUSTOMER');
    // The user's % is escaped so it matches literally.
    expect(JSON.stringify(prisma.user.findMany.mock.calls[0][0].where.OR)).toContain('ra\\\\%');
    expect(prisma.order.groupBy).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id or an admin account', async () => {
    const { prisma, service } = setup();
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.user.findFirst.mock.calls[0][0].where).toEqual({ id: 'x', role: 'CUSTOMER' });
  });

  it('detail includes recent orders with item counts', async () => {
    const { prisma, service } = setup();
    prisma.user.findFirst.mockResolvedValue(user('a'));
    prisma.order.groupBy.mockResolvedValue([
      { userId: 'a', orderStatus: 'PENDING', _count: { _all: 1 }, _sum: { total: dec('80') } },
    ]);
    prisma.order.findMany.mockResolvedValue([
      {
        id: 'o1',
        orderNumber: 'ZEN-1',
        orderStatus: 'PENDING',
        total: dec('80'),
        createdAt: new Date(),
        items: [{ quantity: 2 }, { quantity: 3 }],
      },
    ]);
    const detail = await service.findOne('a');
    expect(detail.totalSpent).toBe('80.00');
    expect(detail.recentOrders[0]).toMatchObject({ orderNumber: 'ZEN-1', total: '80.00', itemCount: 5 });
  });
});

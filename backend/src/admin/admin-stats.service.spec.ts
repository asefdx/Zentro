import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AdminStatsService, LOW_STOCK_THRESHOLD } from './admin-stats.service.js';

const dec = (v: string) => new Prisma.Decimal(v);

function setup(overrides: { revenue?: (string | null)[] } = {}) {
  const sums = overrides.revenue ?? ['1000.50', '100.25', '400.00', '900.75'];
  const aggregate = vi.fn();
  sums.forEach((s) => aggregate.mockReturnValueOnce({ _sum: { total: s === null ? null : dec(s) } }));
  const prisma = {
    order: {
      groupBy: vi.fn().mockReturnValue('groupBy'),
      aggregate,
      findMany: vi.fn().mockReturnValue('recent'),
    },
    user: { count: vi.fn().mockReturnValue('users') },
    product: { count: vi.fn().mockReturnValue('count'), findMany: vi.fn().mockReturnValue('low') },
    // The service passes already-built queries; the fake returns canned results in order.
    $transaction: vi.fn(),
  };
  return { prisma, service: new AdminStatsService(prisma as unknown as PrismaService) };
}

describe('AdminStatsService', () => {
  it('fills every status (also with 0), totals the orders and formats money with 2 decimals', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([
      [
        { orderStatus: 'PENDING', _count: { _all: 3 } },
        { orderStatus: 'CANCELLED', _count: { _all: 1 } },
      ],
      7, // customers
      30, // active
      2, // inactive
      { _sum: { total: dec('1000.5') } },
      { _sum: { total: dec('100.25') } },
      { _sum: { total: null } }, // no orders in the window
      { _sum: { total: dec('900.75') } },
      [{ id: 'p1', name: 'Mat', slug: 'mat', stock: 1 }],
      [
        {
          id: 'o1',
          orderNumber: 'ZEN-1',
          orderStatus: 'PENDING',
          total: dec('250'),
          createdAt: new Date('2026-12-18T00:00:00Z'),
          user: { name: 'Rahim' },
        },
      ],
    ]);
    const stats = await service.getStats(new Date('2026-12-18T10:00:00Z'));
    expect(stats.orders.byStatus).toEqual({
      PENDING: 3,
      CONFIRMED: 0,
      PROCESSING: 0,
      SHIPPED: 0,
      DELIVERED: 0,
      CANCELLED: 1,
    });
    expect(stats.orders.total).toBe(4);
    expect(stats.customers).toBe(7);
    expect(stats.products).toEqual({ active: 30, inactive: 2 });
    expect(stats.revenue).toEqual({ total: '1000.50', today: '100.25', last7Days: '0.00', last30Days: '900.75' });
    expect(stats.lowStockThreshold).toBe(LOW_STOCK_THRESHOLD);
    expect(stats.recentOrders[0]).toMatchObject({ orderNumber: 'ZEN-1', total: '250.00', customerName: 'Rahim' });
  });

  it('excludes cancelled orders from revenue and only lists ACTIVE products at or below the threshold', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([[], 0, 0, 0, { _sum: {} }, { _sum: {} }, { _sum: {} }, { _sum: {} }, [], []]);
    await service.getStats();
    for (const call of prisma.order.aggregate.mock.calls) {
      expect(call[0].where.orderStatus).toEqual({ not: 'CANCELLED' });
    }
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true, stock: { lte: LOW_STOCK_THRESHOLD } } }),
    );
  });

  it('uses growing time windows for today, 7 and 30 days', async () => {
    const { prisma, service } = setup();
    prisma.$transaction.mockResolvedValue([[], 0, 0, 0, { _sum: {} }, { _sum: {} }, { _sum: {} }, { _sum: {} }, [], []]);
    await service.getStats(new Date('2026-12-18T10:00:00Z'));
    const since = prisma.order.aggregate.mock.calls.map((c) => c[0].where.createdAt?.gte as Date | undefined);
    expect(since[0]).toBeUndefined(); // all time
    expect(since[1]!.getTime()).toBeGreaterThan(since[2]!.getTime());
    expect(since[2]!.getTime()).toBeGreaterThan(since[3]!.getTime());
  });
});

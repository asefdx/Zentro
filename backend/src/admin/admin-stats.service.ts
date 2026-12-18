import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { OrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { revenueWindows } from './revenue-windows.js';

/** A product with this much stock or less is listed as "low stock". */
export const LOW_STOCK_THRESHOLD = 5;
const LOW_STOCK_LIST = 10;
const RECENT_ORDERS = 5;

export interface AdminStats {
  orders: { total: number; byStatus: Record<OrderStatus, number> };
  customers: number;
  products: { active: number; inactive: number };
  /** Sums of `Order.total` over non-cancelled orders (unpaid COD orders count: they are sales in progress). */
  revenue: { total: string; today: string; last7Days: string; last30Days: string };
  lowStockThreshold: number;
  lowStock: { id: string; name: string; slug: string; stock: number }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    total: string;
    createdAt: Date;
    customerName: string;
  }[];
}

@Injectable()
export class AdminStatsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Everything is computed by the database (COUNT / SUM / GROUP BY): no rows are loaded to be summed here. */
  async getStats(now: Date = new Date()): Promise<AdminStats> {
    const w = revenueWindows(now);
    const notCancelled = { orderStatus: { not: OrderStatus.CANCELLED } };
    const revenueSince = (since?: Date) =>
      this.prisma.order.aggregate({
        where: { ...notCancelled, ...(since ? { createdAt: { gte: since } } : {}) },
        _sum: { total: true },
      });

    const [
      byStatus,
      customers,
      active,
      inactive,
      all,
      today,
      week,
      month,
      lowStock,
      recent,
    ] = await this.prisma.$transaction([
      this.prisma.order.groupBy({ by: ['orderStatus'], _count: { _all: true }, orderBy: { orderStatus: 'asc' } }),
      this.prisma.user.count({ where: { role: 'CUSTOMER' } }),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.product.count({ where: { isActive: false } }),
      revenueSince(),
      revenueSince(w.today),
      revenueSince(w.last7Days),
      revenueSince(w.last30Days),
      this.prisma.product.findMany({
        where: { isActive: true, stock: { lte: LOW_STOCK_THRESHOLD } },
        select: { id: true, name: true, slug: true, stock: true },
        orderBy: [{ stock: 'asc' }, { name: 'asc' }],
        take: LOW_STOCK_LIST,
      }),
      this.prisma.order.findMany({
        select: {
          id: true,
          orderNumber: true,
          orderStatus: true,
          total: true,
          createdAt: true,
          user: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: RECENT_ORDERS,
      }),
    ]);

    const counts = Object.fromEntries(Object.values(OrderStatus).map((s) => [s, 0])) as Record<OrderStatus, number>;
    for (const g of byStatus) counts[g.orderStatus] = (g._count as { _all: number })._all;
    const money = (sum: Prisma.Decimal | null) => (sum ?? new Prisma.Decimal(0)).toFixed(2);

    return {
      orders: { total: Object.values(counts).reduce((a, b) => a + b, 0), byStatus: counts },
      customers,
      products: { active, inactive },
      revenue: {
        total: money(all._sum.total),
        today: money(today._sum.total),
        last7Days: money(week._sum.total),
        last30Days: money(month._sum.total),
      },
      lowStockThreshold: LOW_STOCK_THRESHOLD,
      lowStock,
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        orderStatus: o.orderStatus,
        total: o.total.toFixed(2),
        createdAt: o.createdAt,
        customerName: o.user.name,
      })),
    };
  }
}

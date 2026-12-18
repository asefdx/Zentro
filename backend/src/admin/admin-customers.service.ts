import { Injectable, NotFoundException } from '@nestjs/common';
import { escapeLike } from '../common/slug.util.js';
import { Prisma } from '../generated/prisma/client.js';
import type { OrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminCustomerQueryDto } from './dto/admin-customer-query.dto.js';

/** Explicit select: the password hash can never leak because it is never read. */
const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  createdAt: true,
} as const;

export interface CustomerStats {
  orderCount: number;
  /** Sum of the totals of this customer's non-cancelled orders. */
  totalSpent: string;
}

export interface AdminCustomerSummary extends CustomerStats {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: Date;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  recentOrders: {
    id: string;
    orderNumber: string;
    orderStatus: OrderStatus;
    total: string;
    itemCount: number;
    createdAt: Date;
  }[];
}

const RECENT_ORDERS = 10;

@Injectable()
export class AdminCustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AdminCustomerQueryDto) {
    const { page, limit, q } = query;
    const like = q ? escapeLike(q) : undefined;
    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
      ...(like
        ? {
            OR: [
              { name: { contains: like, mode: 'insensitive' } },
              { email: { contains: like, mode: 'insensitive' } },
              { phone: { contains: like } },
            ],
          }
        : {}),
    };
    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: CUSTOMER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const stats = await this.statsFor(users.map((u) => u.id));
    const items: AdminCustomerSummary[] = users.map((u) => ({ ...u, ...(stats.get(u.id) ?? EMPTY_STATS) }));
    return {
      items,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: string): Promise<AdminCustomerDetail> {
    // Only CUSTOMER accounts: an admin's id is reported as "not found" here.
    const user = await this.prisma.user.findFirst({
      where: { id, role: 'CUSTOMER' },
      select: CUSTOMER_SELECT,
    });
    if (!user) throw new NotFoundException('Customer not found');
    const [stats, recent] = await Promise.all([
      this.statsFor([id]),
      this.prisma.order.findMany({
        where: { userId: id },
        select: {
          id: true,
          orderNumber: true,
          orderStatus: true,
          total: true,
          createdAt: true,
          items: { select: { quantity: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: RECENT_ORDERS,
      }),
    ]);
    return {
      ...user,
      ...(stats.get(id) ?? EMPTY_STATS),
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        orderStatus: o.orderStatus,
        total: o.total.toFixed(2),
        itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        createdAt: o.createdAt,
      })),
    };
  }

  /** One grouped SQL query for the whole page: order count (all) and money spent (not cancelled). */
  private async statsFor(userIds: string[]): Promise<Map<string, CustomerStats>> {
    const result = new Map<string, CustomerStats>();
    if (userIds.length === 0) return result;
    const groups = await this.prisma.order.groupBy({
      by: ['userId', 'orderStatus'],
      where: { userId: { in: userIds } },
      _count: { _all: true },
      _sum: { total: true },
    });
    const acc = new Map<string, { count: number; spent: Prisma.Decimal }>();
    for (const g of groups) {
      const entry = acc.get(g.userId) ?? { count: 0, spent: new Prisma.Decimal(0) };
      entry.count += g._count._all;
      if (g.orderStatus !== 'CANCELLED' && g._sum.total) entry.spent = entry.spent.add(g._sum.total);
      acc.set(g.userId, entry);
    }
    for (const [id, v] of acc) result.set(id, { orderCount: v.count, totalSpent: v.spent.toFixed(2) });
    return result;
  }
}

const EMPTY_STATS: CustomerStats = { orderCount: 0, totalSpent: '0.00' };

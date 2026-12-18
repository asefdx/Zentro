import { Injectable, NotFoundException } from '@nestjs/common';
import { escapeLike } from '../common/slug.util.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { OrderStatus } from '../generated/prisma/enums.js';
import { ORDER_INCLUDE, OrdersService, toOrderView, type OrderView } from '../orders/orders.service.js';
import { ALLOWED_TRANSITIONS } from '../orders/order-status.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminOrderQueryDto } from './dto/admin-order-query.dto.js';

/** The customer's account details. Never contains the password hash (explicit select). */
const CUSTOMER_SELECT = { id: true, name: true, email: true, phone: true } as const;

export interface OrderCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
}

export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentStatus: string;
  total: string;
  itemCount: number;
  createdAt: Date;
  recipientName: string | null;
  customer: OrderCustomer;
}

export interface AdminOrderDetail extends OrderView {
  customer: OrderCustomer;
  /** The statuses this order may move to next (the server still re-checks every change). */
  nextStatuses: readonly OrderStatus[];
}

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
  ) {}

  async list(query: AdminOrderQueryDto) {
    const { page, limit, status, q } = query;
    const where: Prisma.OrderWhereInput = {
      ...(status ? { orderStatus: status } : {}),
      ...(q ? { OR: searchConditions(q) } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        select: {
          id: true,
          orderNumber: true,
          orderStatus: true,
          paymentStatus: true,
          total: true,
          createdAt: true,
          shippingAddressSnapshot: true,
          items: { select: { quantity: true } },
          user: { select: CUSTOMER_SELECT },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const items: AdminOrderSummary[] = rows.map((r) => ({
      id: r.id,
      orderNumber: r.orderNumber,
      orderStatus: r.orderStatus,
      paymentStatus: r.paymentStatus,
      total: r.total.toFixed(2),
      itemCount: r.items.reduce((n, i) => n + i.quantity, 0),
      createdAt: r.createdAt,
      recipientName: recipientNameOf(r.shippingAddressSnapshot),
      customer: r.user,
    }));
    return {
      items,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: string): Promise<AdminOrderDetail> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { ...ORDER_INCLUDE, user: { select: CUSTOMER_SELECT } },
    });
    if (!order) throw new NotFoundException('Order not found');
    const { user, ...rest } = order;
    return {
      ...toOrderView(rest),
      customer: user,
      nextStatuses: ALLOWED_TRANSITIONS[order.orderStatus],
    };
  }

  /**
   * Moves an order along its status flow. All rules (valid transition, stock return on cancel,
   * COD paid on delivery, concurrent change = 409) live in OrdersService.changeStatus.
   */
  async changeStatus(id: string, to: OrderStatus): Promise<AdminOrderDetail> {
    await this.orders.changeStatus(id, to);
    return this.findOne(id);
  }
}

/** Search across the order number, the account holder and the delivery name/phone (all literal text). */
export function searchConditions(q: string): Prisma.OrderWhereInput[] {
  const like = escapeLike(q);
  return [
    { orderNumber: { contains: like, mode: 'insensitive' } },
    { user: { name: { contains: like, mode: 'insensitive' } } },
    { user: { email: { contains: like, mode: 'insensitive' } } },
    { user: { phone: { contains: like } } },
    { shippingAddressSnapshot: { path: ['recipientName'], string_contains: like } },
    { shippingAddressSnapshot: { path: ['phone'], string_contains: like } },
  ];
}

function recipientNameOf(snapshot: unknown): string | null {
  if (snapshot && typeof snapshot === 'object' && 'recipientName' in snapshot) {
    const name = (snapshot as { recipientName: unknown }).recipientName;
    return typeof name === 'string' ? name : null;
  }
  return null;
}

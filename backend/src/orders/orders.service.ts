import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { OrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateOrderDto, ShippingAddressDto } from './dto/create-order.dto.js';
import { assertTransition } from './order-status.js';
import { calculateShippingFee } from './shipping.js';

const ORDER_INCLUDE = {
  items: { orderBy: { productName: 'asc' } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;
export { ORDER_INCLUDE };

export interface OrderView {
  id: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentMethod: string;
  paymentStatus: string;
  subtotal: string;
  shippingFee: string;
  total: string;
  shippingAddress: unknown;
  createdAt: Date;
  updatedAt: Date;
  items: {
    id: string;
    productId: string | null;
    productName: string;
    productPrice: string;
    quantity: number;
    subtotal: string;
  }[];
}

export interface Quote {
  itemCount: number;
  subtotal: string;
  shippingFee: string;
  total: string;
  hasIssues: boolean;
}

const MAX_ORDER_NUMBER_ATTEMPTS = 3;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Turns the user's cart into an order. Everything happens in ONE database transaction:
   * if any step fails, nothing is saved (no order, no stock change, cart untouched).
   *
   * - Prices and totals are read from the database, never from the client.
   * - Stock is reduced with a conditional UPDATE (`stock >= quantity`), so two customers buying
   *   the last item at the same moment cannot both succeed.
   * - The same `idempotencyKey` returns the original order instead of creating a second one.
   */
  async checkout(
    userId: string,
    dto: CreateOrderDto,
  ): Promise<{ order: OrderView; created: boolean }> {
    const replay = await this.findByIdempotencyKey(userId, dto.idempotencyKey);
    if (replay) return { order: this.toView(replay), created: false };

    for (let attempt = 1; ; attempt++) {
      try {
        const order = await this.prisma.$transaction(
          (tx) => this.createOrderInTransaction(tx, userId, dto),
          { timeout: 15_000 },
        );
        return { order: this.toView(order), created: true };
      } catch (error) {
        // A parallel request with the same key may have won the race (and already emptied the
        // cart, or taken the unique key). Whatever our own error was, return its order instead.
        const winner = await this.findByIdempotencyKey(userId, dto.idempotencyKey);
        if (winner) return { order: this.toView(winner), created: false };
        // No winner, so a unique violation means the random order number collided (very rare).
        if (isUniqueViolation(error) && attempt < MAX_ORDER_NUMBER_ATTEMPTS) continue;
        throw error;
      }
    }
  }

  /** Shows what the customer would pay for the current cart. Does not change anything. */
  async quote(userId: string, district: string): Promise<Quote> {
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      include: { product: { select: { price: true, stock: true, isActive: true } } },
    });
    let subtotal = new Prisma.Decimal(0);
    let itemCount = 0;
    let hasIssues = false;
    for (const item of items) {
      itemCount += item.quantity;
      if (!item.product.isActive || item.product.stock < item.quantity) {
        hasIssues = true;
      } else {
        subtotal = subtotal.add(item.product.price.mul(item.quantity));
      }
    }
    const shippingFee = items.length > 0 ? calculateShippingFee(district) : new Prisma.Decimal(0);
    return {
      itemCount,
      subtotal: subtotal.toFixed(2),
      shippingFee: shippingFee.toFixed(2),
      total: subtotal.add(shippingFee).toFixed(2),
      hasIssues,
    };
  }

  async listForUser(userId: string, page: number, limit: number) {
    const where = { userId };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return {
      items: rows.map((r) => this.toView(r)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  /** Another customer's order is reported as 404 (never 403), so order ids cannot be probed. */
  async findOneForUser(userId: string, orderId: string): Promise<OrderView> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: ORDER_INCLUDE,
    });
    if (!order) throw new NotFoundException('Order not found');
    return this.toView(order);
  }

  /**
   * Moves an order to a new status if the transition is allowed. Cancelling puts the stock back.
   * Delivering a Cash on Delivery order marks it as paid (the courier has collected the cash).
   * Used by the admin order endpoints (Phase 10).
   */
  async changeStatus(
    orderId: string,
    to: OrderStatus,
    guard: { userId?: string; onlyFrom?: OrderStatus } = {},
  ): Promise<OrderView> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, ...(guard.userId ? { userId: guard.userId } : {}) },
        include: ORDER_INCLUDE,
      });
      if (!order) throw new NotFoundException('Order not found');
      if (guard.onlyFrom && order.orderStatus !== guard.onlyFrom) {
        throw new ConflictException(
          `This order is already ${order.orderStatus.toLowerCase()} and can no longer be changed here`,
        );
      }
      assertTransition(order.orderStatus, to);

      // Conditional update: if another admin changed the status meanwhile, this matches 0 rows.
      const changed = await tx.order.updateMany({
        where: { id: orderId, orderStatus: order.orderStatus },
        data: {
          orderStatus: to,
          ...(to === 'DELIVERED' && order.paymentMethod === 'COD'
            ? { paymentStatus: 'PAID' as const }
            : {}),
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('The order was changed by someone else. Reload and try again.');
      }

      if (to === 'CANCELLED') {
        for (const item of order.items) {
          if (item.productId) {
            await tx.product.updateMany({
              where: { id: item.productId },
              data: { stock: { increment: item.quantity } },
            });
          }
        }
      }
      const updated = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: ORDER_INCLUDE,
      });
      return this.toView(updated);
    });
  }

  /**
   * A customer may cancel their OWN order, but only while it is still PENDING (before the shop
   * has confirmed it). Later cancellations go through the shop. Stock is returned by changeStatus.
   * If the shop confirms the order at the same moment, exactly one of the two wins (409 here).
   */
  cancelForUser(userId: string, orderId: string): Promise<OrderView> {
    return this.changeStatus(orderId, 'CANCELLED', { userId, onlyFrom: 'PENDING' });
  }

  private async createOrderInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: CreateOrderDto,
  ): Promise<OrderRow> {
    const cartItems = await tx.cartItem.findMany({
      where: { userId },
      include: { product: true },
      // Always lock products in the same order, so two checkouts can never wait on each other forever.
      orderBy: { productId: 'asc' },
    });
    if (cartItems.length === 0) {
      throw new BadRequestException('Your cart is empty');
    }

    let subtotal = new Prisma.Decimal(0);
    const lines: Prisma.OrderItemCreateWithoutOrderInput[] = [];

    for (const item of cartItems) {
      const { product } = item;
      if (!product.isActive) {
        throw new ConflictException(`${product.name} is no longer available. Remove it from your cart.`);
      }
      if (product.stock < item.quantity) {
        throw new ConflictException(
          product.stock === 0
            ? `${product.name} is out of stock`
            : `Only ${product.stock} of ${product.name} left in stock`,
        );
      }
      // The atomic guard: only succeeds while the stock AND the price are still what we just read.
      const reserved = await tx.product.updateMany({
        where: {
          id: product.id,
          isActive: true,
          price: product.price,
          stock: { gte: item.quantity },
        },
        data: { stock: { decrement: item.quantity } },
      });
      if (reserved.count !== 1) {
        throw new ConflictException(
          `${product.name} just changed (price or stock). Please review your cart and try again.`,
        );
      }
      const lineSubtotal = product.price.mul(item.quantity);
      subtotal = subtotal.add(lineSubtotal);
      lines.push({
        product: { connect: { id: product.id } },
        productName: product.name, // snapshot: later renames or price changes do not touch past orders
        productPrice: product.price,
        quantity: item.quantity,
        subtotal: lineSubtotal,
      });
    }

    const shippingFee = calculateShippingFee(dto.shippingAddress.district);
    const order = await tx.order.create({
      data: {
        user: { connect: { id: userId } },
        orderNumber: generateOrderNumber(),
        subtotal,
        shippingFee,
        total: subtotal.add(shippingFee),
        paymentMethod: 'COD',
        paymentStatus: 'UNPAID', // Cash on Delivery is never "paid" at checkout
        orderStatus: 'PENDING',
        shippingAddressSnapshot: toAddressSnapshot(dto.shippingAddress),
        idempotencyKey: dto.idempotencyKey,
        items: { create: lines },
      },
      include: ORDER_INCLUDE,
    });

    await tx.cartItem.deleteMany({ where: { userId } });
    return order;
  }

  private findByIdempotencyKey(userId: string, key: string) {
    return this.prisma.order.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: key } },
      include: ORDER_INCLUDE,
    });
  }

  private toView(order: OrderRow): OrderView {
    return toOrderView(order);
  }
}

/** Maps a database order (with items) to the JSON shape the API returns. Money becomes 2-decimal strings. */
export function toOrderView(order: OrderRow): OrderView {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal.toFixed(2),
    shippingFee: order.shippingFee.toFixed(2),
    total: order.total.toFixed(2),
    shippingAddress: order.shippingAddressSnapshot,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      productPrice: i.productPrice.toFixed(2),
      quantity: i.quantity,
      subtotal: i.subtotal.toFixed(2),
    })),
  };
}

/** e.g. ZEN-20261217-7K3M9Q — date plus 6 random characters (no look-alike letters or digits). */
export function generateOrderNumber(now: Date = new Date()): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  return `ZEN-${date}-${suffix}`;
}

/** A plain object (not the DTO class instance) so it is stored as clean JSON. */
function toAddressSnapshot(a: ShippingAddressDto): Prisma.InputJsonObject {
  return {
    recipientName: a.recipientName,
    phone: a.phone,
    division: a.division,
    district: a.district,
    area: a.area,
    streetAddress: a.streetAddress,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

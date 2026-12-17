import { BadRequestException } from '@nestjs/common';
import type { OrderStatus } from '../generated/prisma/enums.js';

/**
 * The only allowed order status changes. DELIVERED and CANCELLED are final.
 * Cancelling is possible until the parcel has shipped.
 */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    const allowed = ALLOWED_TRANSITIONS[from];
    throw new BadRequestException(
      allowed.length === 0
        ? `A ${from} order can no longer change status`
        : `Cannot change an order from ${from} to ${to}. Allowed: ${allowed.join(', ')}`,
    );
  }
}

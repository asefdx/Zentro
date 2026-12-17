import { BadRequestException } from '@nestjs/common';
import type { OrderStatus } from '../generated/prisma/enums.js';
import { ALLOWED_TRANSITIONS, assertTransition, canTransition } from './order-status.js';
import { calculateShippingFee, DIVISIONS } from './shipping.js';

const ALL: OrderStatus[] = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

describe('order status transitions', () => {
  it.each([
    ['PENDING', 'CONFIRMED'],
    ['PENDING', 'CANCELLED'],
    ['CONFIRMED', 'PROCESSING'],
    ['CONFIRMED', 'CANCELLED'],
    ['PROCESSING', 'SHIPPED'],
    ['PROCESSING', 'CANCELLED'],
    ['SHIPPED', 'DELIVERED'],
  ] as const)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
    expect(() => assertTransition(from, to)).not.toThrow();
  });

  it.each([
    ['PENDING', 'SHIPPED'], // skipping steps
    ['PENDING', 'DELIVERED'],
    ['CONFIRMED', 'PENDING'], // going backwards
    ['SHIPPED', 'CANCELLED'], // too late to cancel
    ['SHIPPED', 'PROCESSING'],
    ['DELIVERED', 'CANCELLED'], // final states
    ['DELIVERED', 'PENDING'],
    ['CANCELLED', 'PENDING'],
    ['CANCELLED', 'CONFIRMED'],
    ['PENDING', 'PENDING'], // no-op is not a transition
  ] as const)('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => assertTransition(from, to)).toThrow(BadRequestException);
  });

  it('every status has a rule, and the final states allow nothing', () => {
    expect(Object.keys(ALLOWED_TRANSITIONS).sort()).toEqual([...ALL].sort());
    expect(ALLOWED_TRANSITIONS.DELIVERED).toEqual([]);
    expect(ALLOWED_TRANSITIONS.CANCELLED).toEqual([]);
  });

  it('gives a helpful message', () => {
    expect(() => assertTransition('DELIVERED', 'CANCELLED')).toThrow(/can no longer change/);
    expect(() => assertTransition('PENDING', 'SHIPPED')).toThrow(/Allowed: CONFIRMED, CANCELLED/);
  });
});

describe('shipping fee', () => {
  it('is 60 inside Dhaka, whatever the letter case or spacing', () => {
    expect(calculateShippingFee('Dhaka').toString()).toBe('60');
    expect(calculateShippingFee('  DHAKA ').toString()).toBe('60');
  });
  it('is 120 everywhere else', () => {
    expect(calculateShippingFee('Chattogram').toString()).toBe('120');
    expect(calculateShippingFee('Gazipur').toString()).toBe('120');
  });
  it('lists the 8 divisions', () => {
    expect(DIVISIONS).toHaveLength(8);
  });
});

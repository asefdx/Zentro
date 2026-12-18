import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { OrdersService } from './orders.service.js';

const dec = (v: string) => new Prisma.Decimal(v);

function order(status: string, paymentMethod = 'COD') {
  return {
    id: 'o1',
    userId: 'u1',
    orderNumber: 'ZEN-1',
    orderStatus: status,
    paymentMethod,
    paymentStatus: 'UNPAID',
    subtotal: dec('100'),
    shippingFee: dec('60'),
    total: dec('160'),
    shippingAddressSnapshot: {},
    createdAt: new Date(),
    updatedAt: new Date(),
    items: [
      { id: 'i1', productId: 'p1', productName: 'Mat', productPrice: dec('50'), quantity: 2, subtotal: dec('100') },
      { id: 'i2', productId: null, productName: 'Deleted product', productPrice: dec('10'), quantity: 1, subtotal: dec('10') },
    ],
  };
}

function setup(current: ReturnType<typeof order> | null, updateCount = 1) {
  const tx = {
    order: {
      findFirst: vi.fn().mockResolvedValue(current),
      updateMany: vi.fn().mockResolvedValue({ count: updateCount }),
      findUniqueOrThrow: vi.fn().mockResolvedValue(current),
    },
    product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const prisma = { $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  return { tx, service: new OrdersService(prisma as unknown as PrismaService) };
}

describe('OrdersService.changeStatus (used by the admin endpoint)', () => {
  it('a lost race (0 rows updated) is a 409 and the stock is NOT returned', async () => {
    const { tx, service } = setup(order('PENDING'), 0);
    await expect(service.changeStatus('o1', 'CANCELLED')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.product.updateMany).not.toHaveBeenCalled();
  });

  it('the update is conditional on the status that was read', async () => {
    const { tx, service } = setup(order('CONFIRMED'));
    await service.changeStatus('o1', 'PROCESSING');
    expect(tx.order.updateMany.mock.calls[0][0].where).toEqual({ id: 'o1', orderStatus: 'CONFIRMED' });
  });

  it('cancelling returns the stock of every line that still has a product', async () => {
    const { tx, service } = setup(order('PROCESSING'));
    await service.changeStatus('o1', 'CANCELLED');
    expect(tx.product.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.product.updateMany).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { stock: { increment: 2 } } });
  });

  it('an invalid transition is a 400 and writes nothing', async () => {
    const { tx, service } = setup(order('SHIPPED'));
    await expect(service.changeStatus('o1', 'CANCELLED')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.order.updateMany).not.toHaveBeenCalled();
    expect(tx.product.updateMany).not.toHaveBeenCalled();
  });

  it('delivering a COD order marks it paid; other changes do not touch paymentStatus', async () => {
    const delivered = setup(order('SHIPPED'));
    await delivered.service.changeStatus('o1', 'DELIVERED');
    expect(delivered.tx.order.updateMany.mock.calls[0][0].data).toEqual({ orderStatus: 'DELIVERED', paymentStatus: 'PAID' });
    const confirmed = setup(order('PENDING'));
    await confirmed.service.changeStatus('o1', 'CONFIRMED');
    expect(confirmed.tx.order.updateMany.mock.calls[0][0].data).toEqual({ orderStatus: 'CONFIRMED' });
  });

  it('an unknown order is a 404', async () => {
    const { service } = setup(null);
    await expect(service.changeStatus('nope', 'CONFIRMED')).rejects.toBeInstanceOf(NotFoundException);
  });
});

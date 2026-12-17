import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ShippingAddressDto } from '../orders/dto/create-order.dto.js';

/** A customer's address book is small on purpose. */
export const MAX_ADDRESSES = 5;

const SELECT = {
  id: true,
  recipientName: true,
  phone: true,
  division: true,
  district: true,
  area: true,
  streetAddress: true,
} as const;

@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.address.findMany({
      where: { userId },
      select: SELECT,
      orderBy: [{ id: 'asc' }],
    });
  }

  async create(userId: string, dto: ShippingAddressDto) {
    const count = await this.prisma.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES) {
      throw new ConflictException(`You can save up to ${MAX_ADDRESSES} addresses. Delete one first.`);
    }
    return this.prisma.address.create({
      data: {
        userId,
        recipientName: dto.recipientName,
        phone: dto.phone,
        division: dto.division,
        district: dto.district,
        area: dto.area,
        streetAddress: dto.streetAddress,
      },
      select: SELECT,
    });
  }

  /** Always filtered by userId: another customer's address is "not found", never "forbidden". */
  async update(userId: string, id: string, dto: Partial<ShippingAddressDto>) {
    await this.findOwn(userId, id);
    const data = {
      ...(dto.recipientName !== undefined ? { recipientName: dto.recipientName } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.division !== undefined ? { division: dto.division } : {}),
      ...(dto.district !== undefined ? { district: dto.district } : {}),
      ...(dto.area !== undefined ? { area: dto.area } : {}),
      ...(dto.streetAddress !== undefined ? { streetAddress: dto.streetAddress } : {}),
    };
    // updateMany with userId in the filter: even a race cannot touch someone else's row.
    const result = await this.prisma.address.updateMany({ where: { id, userId }, data });
    if (result.count !== 1) throw new NotFoundException('Address not found');
    return this.findOwn(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const result = await this.prisma.address.deleteMany({ where: { id, userId } });
    if (result.count !== 1) throw new NotFoundException('Address not found');
  }

  private async findOwn(userId: string, id: string) {
    const address = await this.prisma.address.findFirst({ where: { id, userId }, select: SELECT });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }
}

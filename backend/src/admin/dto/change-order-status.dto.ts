import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { OrderStatus } from '../../generated/prisma/enums.js';
import { ORDER_STATUSES } from './admin-order-query.dto.js';

export class ChangeOrderStatusDto {
  @ApiProperty({ enum: ORDER_STATUSES, example: 'CONFIRMED' })
  @IsIn(ORDER_STATUSES)
  status!: OrderStatus;
}

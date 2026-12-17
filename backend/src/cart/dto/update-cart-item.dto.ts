import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_LINE_QUANTITY } from './add-to-cart.dto.js';

export class UpdateCartItemDto {
  @ApiProperty({ description: 'New quantity (replaces the old one)', minimum: 1, maximum: MAX_LINE_QUANTITY })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}

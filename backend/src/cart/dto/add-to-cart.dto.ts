import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Largest quantity of one product in a cart line. Stock is checked separately. */
export const MAX_LINE_QUANTITY = 99;

/** Note: there is deliberately no price field. Prices always come from the database. */
export class AddToCartDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_LINE_QUANTITY, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity: number = 1;
}

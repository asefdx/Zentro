import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { ProductQueryDto } from './product-query.dto.js';

/** Admin list: same filters as the public list, plus an active/inactive filter. */
export class AdminProductQueryDto extends ProductQueryDto {
  @ApiPropertyOptional({ description: 'true = only active, false = only inactive, omit = both' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;
}

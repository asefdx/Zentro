import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { BD_PHONE_REGEX } from '../../auth/dto/register.dto.js';
import { DIVISIONS } from '../shipping.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ShippingAddressDto {
  @ApiProperty({ example: 'Rahim Uddin' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  recipientName!: string;

  @ApiProperty({ example: '01712345678' })
  @Transform(trim)
  @Matches(BD_PHONE_REGEX, { message: 'phone must be a valid Bangladeshi mobile number' })
  phone!: string;

  @ApiProperty({ enum: DIVISIONS, example: 'Dhaka' })
  @IsIn(DIVISIONS)
  division!: string;

  @ApiProperty({ example: 'Dhaka' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  district!: string;

  @ApiProperty({ example: 'Mirpur' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  area!: string;

  @ApiProperty({ example: 'House 12, Road 5, Section 10' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  streetAddress!: string;
}

/**
 * There are deliberately no price, total, user or status fields: the server computes all of
 * them, and unknown fields are rejected with 400.
 */
export class CreateOrderDto {
  @ApiProperty({ type: ShippingAddressDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress!: ShippingAddressDto;

  @ApiProperty({ enum: ['COD'], description: 'Cash on Delivery is the only supported method' })
  @Equals('COD')
  paymentMethod!: 'COD';

  @ApiProperty({
    format: 'uuid',
    description:
      'A random UUID created once per checkout attempt. Sending the same key again returns the original order instead of creating a second one.',
  })
  @IsUUID()
  idempotencyKey!: string;
}

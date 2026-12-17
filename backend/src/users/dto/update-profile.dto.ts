import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { BD_PHONE_REGEX } from '../../auth/dto/register.dto.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Only name and phone can be edited here. Email, role and password have their own, safer flows
 * (role can never be changed by the customer; email change needs verification, not built yet).
 */
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Rahim Uddin' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ example: '01712345678', nullable: true, description: 'null removes the number' })
  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null)
  @Transform(trim)
  @Matches(BD_PHONE_REGEX, { message: 'phone must be a valid Bangladeshi mobile number' })
  phone?: string | null;
}

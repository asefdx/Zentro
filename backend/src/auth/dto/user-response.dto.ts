import { ApiProperty } from '@nestjs/swagger';

/** Swagger description of a user. The password hash is never part of it. */
export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ nullable: true, type: String })
  phone!: string | null;

  @ApiProperty({ enum: ['CUSTOMER', 'ADMIN'] })
  role!: 'CUSTOMER' | 'ADMIN';

  @ApiProperty()
  createdAt!: Date;
}

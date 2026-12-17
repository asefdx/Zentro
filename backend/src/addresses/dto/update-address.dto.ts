import { PartialType } from '@nestjs/swagger';
import { ShippingAddressDto } from '../../orders/dto/create-order.dto.js';

/** Every field optional; each one that is sent is validated with the same rules as on create. */
export class UpdateAddressDto extends PartialType(ShippingAddressDto) {}

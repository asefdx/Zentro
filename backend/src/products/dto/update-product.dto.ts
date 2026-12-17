import { PartialType } from '@nestjs/swagger';
import { CreateProductDto } from './create-product.dto.js';

/** Every field optional. Send `stock` to update inventory. */
export class UpdateProductDto extends PartialType(CreateProductDto) {}

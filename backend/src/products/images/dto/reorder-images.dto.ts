import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';
import { MAX_IMAGES_PER_PRODUCT } from '../image-validation.js';

export class ReorderImagesDto {
  @ApiProperty({
    description: 'All image ids of the product in the desired order (first = main image).',
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMAGES_PER_PRODUCT)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  imageIds!: string[];
}

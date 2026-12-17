import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { ReorderImagesDto } from './dto/reorder-images.dto.js';
import { MAX_IMAGE_BYTES } from './image-validation.js';
import { ProductImagesService } from './product-images.service.js';

@ApiTags('Admin: Product images')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@ApiForbiddenResponse({ description: 'Signed in but not an ADMIN' })
// Guards run before the file interceptor, so unauthenticated users cannot even send a file body through multer.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/products/:productId/images')
export class AdminProductImagesController {
  constructor(private readonly images: ProductImagesService) {}

  @Post()
  @ApiOperation({
    summary: 'Upload one product image',
    description:
      'multipart/form-data with a single "file" field. JPEG, PNG or WebP, max 5 MB, max 8 images per product. The new image is added last.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 },
    }),
  )
  async upload(
    @Param('productId', ParseUUIDPipe) productId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return { data: await this.images.upload(productId, file) };
  }

  @Patch('order')
  @ApiOperation({ summary: 'Set the display order of a product\'s images (first = main image)' })
  async reorder(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ReorderImagesDto,
  ) {
    return { data: await this.images.reorder(productId, dto.imageIds) };
  }

  @Delete(':imageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a product image (database row and stored file)' })
  @ApiNoContentResponse({ description: 'Deleted' })
  async remove(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<void> {
    await this.images.remove(productId, imageId);
  }
}

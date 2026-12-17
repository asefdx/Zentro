import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import {
  MAX_IMAGES_PER_PRODUCT,
  type UploadedFileLike,
  validateImageFile,
} from './image-validation.js';

@Injectable()
export class ProductImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async upload(productId: string, file: UploadedFileLike | undefined) {
    await this.assertProductExists(productId);
    const { mime, ext } = validateImageFile(file);

    const existing = await this.prisma.productImage.aggregate({
      where: { productId },
      _count: true,
      _max: { sortOrder: true },
    });
    if (existing._count >= MAX_IMAGES_PER_PRODUCT) {
      throw new ConflictException(
        `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images. Delete one first.`,
      );
    }

    // The stored name is generated here. The client's file name is never used in the path.
    const path = `products/${productId}/${randomUUID()}.${ext}`;
    const url = await this.storage.upload(path, file!.buffer, mime);
    try {
      return await this.prisma.productImage.create({
        data: {
          productId,
          url,
          sortOrder: (existing._max.sortOrder ?? -1) + 1,
        },
      });
    } catch (error) {
      await this.storage.remove([path]); // do not leave an orphan file behind
      throw error;
    }
  }

  async remove(productId: string, imageId: string): Promise<void> {
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) throw new NotFoundException('Image not found');
    await this.prisma.productImage.delete({ where: { id: imageId } });
    const path = this.storage.pathFromPublicUrl(image.url);
    if (path) await this.storage.remove([path]);
  }

  async reorder(productId: string, imageIds: string[]) {
    await this.assertProductExists(productId);
    const current = await this.prisma.productImage.findMany({
      where: { productId },
      select: { id: true },
    });
    const currentIds = new Set(current.map((i) => i.id));
    if (
      new Set(imageIds).size !== imageIds.length ||
      imageIds.length !== currentIds.size ||
      !imageIds.every((id) => currentIds.has(id))
    ) {
      throw new BadRequestException(
        'imageIds must list every image of this product exactly once.',
      );
    }
    await this.prisma.$transaction(
      imageIds.map((id, index) =>
        this.prisma.productImage.update({
          where: { id },
          data: { sortOrder: index },
        }),
      ),
    );
    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  private async assertProductExists(productId: string): Promise<void> {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');
  }
}

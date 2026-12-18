import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { escapeLike, slugify, uniqueSlug } from '../common/slug.util.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { AdminProductQueryDto } from './dto/admin-product-query.dto.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { ProductQueryDto, ProductSort } from './dto/product-query.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';

const PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ProductInclude;

const ORDER_BY: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  'price-asc': [{ price: 'asc' }, { id: 'asc' }],
  'price-desc': [{ price: 'desc' }, { id: 'asc' }],
  name: [{ name: 'asc' }, { id: 'asc' }],
};

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Public catalogue: only active products. */
  findAllPublic(query: ProductQueryDto) {
    return this.list(query, { isActive: true });
  }

  /** Admin catalogue: active and inactive, optionally filtered by isActive. */
  findAllAdmin(query: AdminProductQueryDto) {
    return this.list(
      query,
      query.isActive === undefined ? {} : { isActive: query.isActive },
    );
  }

  async findByIdPublic(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, isActive: true },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findBySlugPublic(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async findByIdAdmin(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async create(dto: CreateProductDto) {
    this.assertComparePrice(dto.price, dto.compareAtPrice);
    await this.assertCategoryExists(dto.categoryId);
    const slug = await this.generateSlug(dto.name);
    return this.prisma.product.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description,
        price: dto.price,
        compareAtPrice: dto.compareAtPrice,
        stock: dto.stock,
        categoryId: dto.categoryId,
        isActive: dto.isActive ?? true,
      },
      include: PRODUCT_INCLUDE,
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.findByIdAdmin(id);
    // Validate the final combination, not just the fields that were sent.
    const price = dto.price ?? Number(existing.price);
    // `compareAtPrice: null` removes the old (struck-through) price: then there is nothing to compare.
    const clearsCompare = (dto.compareAtPrice as number | null | undefined) === null;
    const compareAtPrice = clearsCompare
      ? undefined
      : (dto.compareAtPrice ??
        (existing.compareAtPrice === null ? undefined : Number(existing.compareAtPrice)));
    this.assertComparePrice(price, compareAtPrice);
    if (dto.categoryId) await this.assertCategoryExists(dto.categoryId);

    // The slug stays stable on rename so existing product links keep working.
    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        price: dto.price,
        compareAtPrice: dto.compareAtPrice,
        stock: dto.stock,
        categoryId: dto.categoryId,
        isActive: dto.isActive,
      },
      include: PRODUCT_INCLUDE,
    });
  }

  /**
   * Deletes a product that was never ordered. A product that appears in past orders is
   * deactivated instead, so order history and reporting stay intact.
   */
  async remove(id: string): Promise<{ id: string; deleted: boolean; deactivated: boolean }> {
    await this.findByIdAdmin(id);
    const orderedCount = await this.prisma.orderItem.count({
      where: { productId: id },
    });
    if (orderedCount > 0) {
      await this.prisma.product.update({ where: { id }, data: { isActive: false } });
      return { id, deleted: false, deactivated: true };
    }
    const images = await this.prisma.productImage.findMany({
      where: { productId: id },
      select: { url: true },
    });
    await this.prisma.product.delete({ where: { id } });
    // Image rows are removed by the database (cascade); also remove the stored files, best effort.
    const paths = images
      .map((i) => this.storage.pathFromPublicUrl(i.url))
      .filter((p): p is string => p !== null);
    if (paths.length > 0) await this.storage.remove(paths);
    return { id, deleted: true, deactivated: false };
  }

  /**
   * Stock check used by the cart and checkout phases. Throws if the product is missing,
   * inactive, or has less stock than requested. Always run it again inside the checkout transaction.
   */
  async assertAvailable(productId: string, quantity: number) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true, name: true, price: true, stock: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    if (quantity < 1) throw new BadRequestException('Quantity must be at least 1');
    if (product.stock < quantity) {
      throw new ConflictException(
        product.stock === 0
          ? `${product.name} is out of stock`
          : `Only ${product.stock} of ${product.name} left in stock`,
      );
    }
    return product;
  }

  private async list(query: ProductQueryDto, base: Prisma.ProductWhereInput) {
    const { page, limit, q, category, minPrice, maxPrice, onSale, sort } = query;
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    const where: Prisma.ProductWhereInput = {
      ...base,
      ...(category ? { category: { slug: category } } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? { price: { gte: minPrice, lte: maxPrice } }
        : {}),
      // compareAtPrice is only ever stored when it is higher than price, so "has one" = "on sale".
      ...(onSale ? { compareAtPrice: { not: null } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: escapeLike(q), mode: 'insensitive' } },
              { description: { contains: escapeLike(q), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: PRODUCT_INCLUDE,
        orderBy: ORDER_BY[sort],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const meta: PageMeta = {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
    return { items, meta };
  }

  private assertComparePrice(price: number, compareAtPrice?: number): void {
    if (compareAtPrice !== undefined && compareAtPrice <= price) {
      throw new BadRequestException(
        'compareAtPrice must be higher than price (it is the original, struck-through price)',
      );
    }
  }

  private async assertCategoryExists(categoryId: string): Promise<void> {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) throw new BadRequestException('Category does not exist');
  }

  private generateSlug(name: string): Promise<string> {
    return uniqueSlug(slugify(name), (s) =>
      this.prisma.product
        .findUnique({ where: { slug: s }, select: { id: true } })
        .then((p) => p !== null),
    );
  }
}

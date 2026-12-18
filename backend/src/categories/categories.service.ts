import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { slugify, uniqueSlug } from '../common/slug.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

/** Product counts only include active products, so the public number matches what shoppers can see. */
const WITH_ACTIVE_COUNT = {
  _count: { select: { products: { where: { isActive: true } } } },
} as const;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: WITH_ACTIVE_COUNT,
    });
  }

  /** Admin list: the count includes inactive products, because those also block deleting a category. */
  findAllAdmin() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: WITH_ACTIVE_COUNT,
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async create(dto: CreateCategoryDto) {
    await this.assertNameFree(dto.name);
    const slug = await uniqueSlug(slugify(dto.name), (s) =>
      this.prisma.category
        .findUnique({ where: { slug: s } })
        .then((c) => c !== null),
    );
    return this.prisma.category.create({
      data: { name: dto.name, slug, description: dto.description },
      include: WITH_ACTIVE_COUNT,
    });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const existing = await this.findOne(id);
    if (dto.name !== undefined && dto.name !== existing.name) {
      await this.assertNameFree(dto.name, id);
    }
    // The slug is kept stable on rename so existing links keep working.
    return this.prisma.category.update({
      where: { id },
      data: { name: dto.name, description: dto.description },
      include: WITH_ACTIVE_COUNT,
    });
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    const productCount = await this.prisma.product.count({
      where: { categoryId: id },
    });
    if (productCount > 0) {
      throw new ConflictException(
        `Cannot delete a category that still has ${productCount} product(s). Move or delete them first.`,
      );
    }
    await this.prisma.category.delete({ where: { id } });
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.category.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException('A category with this name already exists');
  }
}

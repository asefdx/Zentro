import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProductsService } from '../products/products.service.js';
import type { AddToCartDto } from './dto/add-to-cart.dto.js';

const CART_ITEM_INCLUDE = {
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      price: true,
      compareAtPrice: true,
      stock: true,
      isActive: true,
      images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true } },
    },
  },
} satisfies Prisma.CartItemInclude;

type CartItemRow = Prisma.CartItemGetPayload<{ include: typeof CART_ITEM_INCLUDE }>;

export interface CartLine {
  id: string;
  productId: string;
  quantity: number;
  /** false when the product was deactivated or has less stock than the cart quantity. */
  available: boolean;
  issue: string | null;
  product: {
    id: string;
    name: string;
    slug: string;
    stock: number;
    image: string | null;
    compareAtPrice: string | null;
  };
  unitPrice: string;
  lineTotal: string;
}

export interface CartView {
  items: CartLine[];
  /** Number of units across all lines (what the cart badge shows). */
  totalItems: number;
  /** Sum of the lines that can currently be bought. Money is a 2-decimal string. */
  subtotal: string;
  hasIssues: boolean;
}

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
  ) {}

  async getCart(userId: string): Promise<CartView> {
    const rows = await this.prisma.cartItem.findMany({
      where: { userId },
      include: CART_ITEM_INCLUDE,
      orderBy: [{ id: 'asc' }],
    });
    return this.toView(rows);
  }

  /** Adds a product. If it is already in the cart, the quantities are added together. */
  async addItem(userId: string, dto: AddToCartDto): Promise<CartView> {
    const existing = await this.prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId: dto.productId } },
      select: { quantity: true },
    });
    const wanted = (existing?.quantity ?? 0) + dto.quantity;
    // Throws 404 for unknown/inactive products and 409 when stock is too low.
    await this.products.assertAvailable(dto.productId, wanted);

    await this.prisma.cartItem.upsert({
      where: { userId_productId: { userId, productId: dto.productId } },
      create: { userId, productId: dto.productId, quantity: dto.quantity },
      update: { quantity: wanted },
    });
    return this.getCart(userId);
  }

  async updateQuantity(userId: string, itemId: string, quantity: number): Promise<CartView> {
    const item = await this.findOwnItem(userId, itemId);
    await this.products.assertAvailable(item.productId, quantity);
    await this.prisma.cartItem.update({ where: { id: itemId }, data: { quantity } });
    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string): Promise<CartView> {
    await this.findOwnItem(userId, itemId);
    await this.prisma.cartItem.delete({ where: { id: itemId } });
    return this.getCart(userId);
  }

  /** Another user's item is reported as "not found", never as "forbidden", so ids cannot be probed. */
  private async findOwnItem(userId: string, itemId: string) {
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, userId },
      select: { id: true, productId: true },
    });
    if (!item) throw new NotFoundException('Cart item not found');
    return item;
  }

  private toView(rows: CartItemRow[]): CartView {
    let subtotal = new Prisma.Decimal(0);
    let totalItems = 0;

    const items = rows.map((row): CartLine => {
      const { product } = row;
      const issue = !product.isActive
        ? 'This product is no longer available'
        : product.stock < row.quantity
          ? product.stock === 0
            ? 'Out of stock'
            : `Only ${product.stock} left in stock`
          : null;
      const lineTotal = product.price.mul(row.quantity);
      totalItems += row.quantity;
      if (issue === null) subtotal = subtotal.add(lineTotal);

      return {
        id: row.id,
        productId: row.productId,
        quantity: row.quantity,
        available: issue === null,
        issue,
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          stock: product.stock,
          image: product.images[0]?.url ?? null,
          compareAtPrice: product.compareAtPrice?.toFixed(2) ?? null,
        },
        unitPrice: product.price.toFixed(2),
        lineTotal: lineTotal.toFixed(2),
      };
    });

    return {
      items,
      totalItems,
      subtotal: subtotal.toFixed(2),
      hasIssues: items.some((i) => !i.available),
    };
  }
}


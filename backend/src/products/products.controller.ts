import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ProductQueryDto } from './dto/product-query.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({
    summary: 'List active products',
    description:
      'Supports search (q), category slug, price range, sorting and pagination. Prices are returned as decimal strings.',
  })
  @ApiOkResponse({ description: '{ data: Product[], meta: { page, limit, total, totalPages } }' })
  async findAll(@Query() query: ProductQueryDto) {
    const { items, meta } = await this.products.findAllPublic(query);
    return { data: items, meta };
  }

  // Declared before ':id' so "slug" is never treated as an id.
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get one active product by slug' })
  @ApiNotFoundResponse({ description: 'No active product with this slug' })
  async findBySlug(@Param('slug') slug: string) {
    return { data: await this.products.findBySlugPublic(slug) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one active product by id' })
  @ApiNotFoundResponse({ description: 'No active product with this id' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.products.findByIdPublic(id) };
  }
}

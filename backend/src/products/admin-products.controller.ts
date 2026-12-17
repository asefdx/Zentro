import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { AdminProductQueryDto } from './dto/admin-product-query.dto.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('Admin: Products')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@ApiForbiddenResponse({ description: 'Signed in but not an ADMIN' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List all products, including inactive ones' })
  async findAll(@Query() query: AdminProductQueryDto) {
    const { items, meta } = await this.products.findAllAdmin(query);
    return { data: items, meta };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get any product by id, including inactive ones' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.products.findByIdAdmin(id) };
  }

  @Post()
  @ApiOperation({ summary: 'Create a product (slug is generated from the name)' })
  async create(@Body() dto: CreateProductDto) {
    return { data: await this.products.create(dto) };
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a product',
    description: 'Send only the fields to change. Use `stock` to update inventory.',
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return { data: await this.products.update(id, dto) };
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a product',
    description:
      'A product that was never ordered is deleted. A product that appears in past orders is deactivated instead (deactivated: true) so order history stays intact.',
  })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.products.remove(id) };
  }
}

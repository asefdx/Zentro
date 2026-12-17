import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { SafeUser } from '../users/users.service.js';
import { CartService } from './cart.service.js';
import { AddToCartDto } from './dto/add-to-cart.dto.js';
import { UpdateCartItemDto } from './dto/update-cart-item.dto.js';

@ApiTags('Cart')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(JwtAuthGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({
    summary: 'Get my cart',
    description:
      'Prices, line totals and the subtotal are computed on the server from current database prices.',
  })
  @ApiOkResponse({ description: '{ data: { items, totalItems, subtotal, hasIssues } }' })
  async get(@CurrentUser() user: SafeUser) {
    return { data: await this.cart.getCart(user.id) };
  }

  @Post()
  @ApiOperation({
    summary: 'Add a product to my cart',
    description: 'Adding a product that is already in the cart increases its quantity.',
  })
  @ApiCreatedResponse({ description: 'The updated cart' })
  @ApiNotFoundResponse({ description: 'Product does not exist or is not active' })
  @ApiConflictResponse({ description: 'Not enough stock' })
  async add(@CurrentUser() user: SafeUser, @Body() dto: AddToCartDto) {
    return { data: await this.cart.addItem(user.id, dto) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Set the quantity of one cart line' })
  @ApiNotFoundResponse({ description: 'Not one of my cart items' })
  @ApiConflictResponse({ description: 'Not enough stock' })
  async update(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return { data: await this.cart.updateQuantity(user.id, id, dto.quantity) };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove one line from my cart' })
  @ApiNotFoundResponse({ description: 'Not one of my cart items' })
  async remove(@CurrentUser() user: SafeUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.cart.removeItem(user.id, id) };
  }
}

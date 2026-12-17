import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { SafeUser } from '../users/users.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderListQueryDto } from './dto/order-list-query.dto.js';
import { QuoteQueryDto } from './dto/quote-query.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Orders')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Place an order from my cart (Cash on Delivery)',
    description:
      'Prices, totals and shipping are calculated on the server. Runs in one database transaction. Sending the same idempotencyKey again returns the original order (200) instead of creating another.',
  })
  @ApiCreatedResponse({ description: 'Order created' })
  @ApiOkResponse({ description: 'Same idempotencyKey as an earlier request: the original order' })
  @ApiBadRequestResponse({ description: 'Empty cart or invalid address' })
  @ApiConflictResponse({ description: 'A product is out of stock, inactive or changed price' })
  async create(
    @CurrentUser() user: SafeUser,
    @Body() dto: CreateOrderDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { order, created } = await this.orders.checkout(user.id, dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return { data: order };
  }

  // Declared before ':id' so "quote" and "my-orders" are never treated as ids.
  @Get('quote')
  @ApiOperation({ summary: 'Preview subtotal, shipping fee and total for my cart' })
  async quote(@CurrentUser() user: SafeUser, @Query() query: QuoteQueryDto) {
    return { data: await this.orders.quote(user.id, query.district) };
  }

  @Get('my-orders')
  @ApiOperation({ summary: 'List my orders, newest first' })
  async myOrders(@CurrentUser() user: SafeUser, @Query() query: OrderListQueryDto) {
    const { items, meta } = await this.orders.listForUser(user.id, query.page, query.limit);
    return { data: items, meta };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel my order',
    description: 'Only while the order is still PENDING. The stock is put back.',
  })
  @ApiNotFoundResponse({ description: 'Not one of my orders' })
  @ApiConflictResponse({ description: 'The order is no longer pending' })
  async cancel(@CurrentUser() user: SafeUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.orders.cancelForUser(user.id, id) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my orders' })
  @ApiNotFoundResponse({ description: 'Not one of my orders' })
  async findOne(@CurrentUser() user: SafeUser, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.orders.findOneForUser(user.id, id) };
  }
}

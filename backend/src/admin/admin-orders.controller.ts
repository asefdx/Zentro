import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { AdminOrdersService } from './admin-orders.service.js';
import { AdminOrderQueryDto } from './dto/admin-order-query.dto.js';
import { ChangeOrderStatusDto } from './dto/change-order-status.dto.js';

@ApiTags('Admin: Orders')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@ApiForbiddenResponse({ description: 'Signed in but not an ADMIN' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get()
  @ApiOperation({
    summary: 'List all orders, newest first',
    description: 'Filter by status and search by order number, customer name/email/phone or delivery name/phone.',
  })
  async list(@Query() query: AdminOrderQueryDto) {
    const { items, meta } = await this.orders.list(query);
    return { data: items, meta };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One order with items, delivery address snapshot, customer and the allowed next statuses' })
  @ApiNotFoundResponse({ description: 'No such order' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.orders.findOne(id) };
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Change the status of an order',
    description:
      'Flow: PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED. CANCELLED is allowed up to PROCESSING and returns the stock. DELIVERED marks a Cash on Delivery order as PAID.',
  })
  @ApiBadRequestResponse({ description: 'Not an allowed transition from the current status' })
  @ApiConflictResponse({ description: 'The order was changed by someone else at the same moment' })
  @ApiNotFoundResponse({ description: 'No such order' })
  async changeStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeOrderStatusDto) {
    return { data: await this.orders.changeStatus(id, dto.status) };
  }
}

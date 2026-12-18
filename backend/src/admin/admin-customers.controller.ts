import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import {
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
import { AdminCustomersService } from './admin-customers.service.js';
import { AdminCustomerQueryDto } from './dto/admin-customer-query.dto.js';

@ApiTags('Admin: Customers')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@ApiForbiddenResponse({ description: 'Signed in but not an ADMIN' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly customers: AdminCustomersService) {}

  @Get()
  @ApiOperation({ summary: 'List customers (newest first) with order count and total spent' })
  async list(@Query() query: AdminCustomerQueryDto) {
    const { items, meta } = await this.customers.list(query);
    return { data: items, meta };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One customer: profile, order count, total spent and recent orders' })
  @ApiNotFoundResponse({ description: 'No such customer' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.customers.findOne(id) };
  }
}

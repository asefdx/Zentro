import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ShippingAddressDto } from '../orders/dto/create-order.dto.js';
import type { SafeUser } from '../users/users.service.js';
import { AddressesService } from './addresses.service.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

@ApiTags('Addresses')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(JwtAuthGuard)
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'List my saved addresses' })
  async list(@CurrentUser() user: SafeUser) {
    return { data: await this.addresses.list(user.id) };
  }

  @Post()
  @ApiOperation({ summary: 'Save a new address (up to 5)' })
  @ApiConflictResponse({ description: 'Already 5 saved addresses' })
  async create(@CurrentUser() user: SafeUser, @Body() dto: ShippingAddressDto) {
    return { data: await this.addresses.create(user.id, dto) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit one of my addresses' })
  @ApiNotFoundResponse({ description: 'Not one of my addresses' })
  async update(
    @CurrentUser() user: SafeUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return { data: await this.addresses.update(user.id, id, dto) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete one of my addresses' })
  @ApiNotFoundResponse({ description: 'Not one of my addresses' })
  async remove(@CurrentUser() user: SafeUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.addresses.remove(user.id, id);
  }
}

import { Body, Controller, HttpCode, HttpStatus, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService, type SafeUser } from './users.service.js';

@ApiTags('Account')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch()
  @ApiOperation({ summary: 'Update my name and phone', description: 'Email, role and password cannot be changed here.' })
  @ApiOkResponse({ description: 'The updated user' })
  @ApiBadRequestResponse({ description: 'Invalid name/phone, or an unknown field such as role or email' })
  async updateProfile(@CurrentUser() user: SafeUser, @Body() dto: UpdateProfileDto) {
    return { data: await this.users.updateProfile(user.id, dto) };
  }

  @Patch('password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Change my password' })
  @ApiOkResponse({ description: 'Password changed' })
  @ApiBadRequestResponse({ description: 'Wrong current password, or the new one is weak or unchanged' })
  async changePassword(@CurrentUser() user: SafeUser, @Body() dto: ChangePasswordDto) {
    await this.users.changePassword(user.id, dto.currentPassword, dto.newPassword);
    return { data: { message: 'Password changed' } };
  }
}

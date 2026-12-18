import { Body, Controller, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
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
}

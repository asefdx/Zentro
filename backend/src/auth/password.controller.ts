import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Patch,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ChangePasswordDto } from '../users/dto/change-password.dto.js';
import type { SafeUser } from '../users/users.service.js';
import { setAuthCookie } from './auth-cookie.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

/**
 * Lives in the auth module because a password change also issues a new session token
 * (the URL stays /users/me/password). Changing it signs out every OTHER device.
 */
@ApiTags('Account')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Not signed in' })
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class PasswordController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Patch('password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Change my password',
    description:
      'Signs out every other device. This device gets a fresh auth cookie and stays signed in.',
  })
  @ApiOkResponse({ description: 'Password changed' })
  @ApiBadRequestResponse({
    description: 'Wrong current password, or the new one is weak or unchanged',
  })
  async changePassword(
    @CurrentUser() user: SafeUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.changePassword(
      user,
      dto.currentPassword,
      dto.newPassword,
    );
    setAuthCookie(res, this.config, session.accessToken, session.expiresInMs);
    return { data: { message: 'Password changed' } };
  }
}

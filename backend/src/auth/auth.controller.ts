import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import type { SafeUser } from '../users/users.service.js';
import { AUTH_COOKIE_NAME } from './auth.constants.js';
import { AuthResult, AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

const ONE_MINUTE_MS = 60_000;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE_MS } })
  @ApiOperation({
    summary: 'Create a customer account and sign in',
    description:
      'The role is always CUSTOMER. Sets the httpOnly auth cookie on success.',
  })
  @ApiCreatedResponse({ description: 'Account created', type: UserResponseDto })
  @ApiConflictResponse({ description: 'Email already registered' })
  @ApiTooManyRequestsResponse({ description: 'Too many attempts' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: SafeUser }> {
    const result = await this.auth.register(dto);
    this.setAuthCookie(res, result);
    return { data: result.user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE_MS } })
  @ApiOperation({
    summary: 'Sign in',
    description: 'Sets the httpOnly auth cookie on success.',
  })
  @ApiOkResponse({ description: 'Signed in', type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  @ApiTooManyRequestsResponse({ description: 'Too many attempts' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ data: SafeUser }> {
    const result = await this.auth.login(dto);
    this.setAuthCookie(res, result);
    return { data: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out (clears the auth cookie)' })
  @ApiOkResponse({ description: 'Cookie cleared' })
  logout(@Res({ passthrough: true }) res: Response): {
    data: { message: string };
  } {
    res.clearCookie(AUTH_COOKIE_NAME, this.cookieOptions());
    return { data: { message: 'Logged out' } };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Get the signed-in user' })
  @ApiOkResponse({ description: 'The current user', type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Not signed in' })
  me(@CurrentUser() user: SafeUser): { data: SafeUser } {
    return { data: user };
  }

  private setAuthCookie(res: Response, result: AuthResult): void {
    res.cookie(AUTH_COOKIE_NAME, result.accessToken, {
      ...this.cookieOptions(),
      maxAge: result.expiresInMs,
    });
  }

  /**
   * httpOnly: JavaScript cannot read the cookie (XSS cannot steal the token).
   * secure: HTTPS only in production. sameSite: lax by default; "none" (requires
   * secure) is only for a frontend and backend on different sites.
   */
  private cookieOptions(): CookieOptions {
    const sameSite = (
      this.config.get<string>('COOKIE_SAME_SITE') ?? 'lax'
    ).toLowerCase() as 'lax' | 'strict' | 'none';
    const production = this.config.get<string>('NODE_ENV') === 'production';
    return {
      httpOnly: true,
      secure: production || sameSite === 'none',
      sameSite,
      path: '/',
    };
  }
}

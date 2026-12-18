import { BadRequestException, Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { BCRYPT_ROUNDS } from '../auth/auth.constants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Role } from '../generated/prisma/enums.js';
import type { UpdateProfileDto } from './dto/update-profile.dto.js';

/** A user without the password hash. This is the only shape that leaves the service layer. */
export interface SafeUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  createdAt: Date;
}

export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
} as const;

export interface CreateCustomerInput {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Includes the password hash. Only AuthService may use this (for login). */
  findByEmailWithPassword(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /** For the JWT strategy only: the safe user plus the current token version. */
  async findForAuth(id: string): Promise<(SafeUser & { tokenVersion: number }) | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { ...SAFE_USER_SELECT, tokenVersion: true },
    });
  }

  findById(id: string): Promise<SafeUser | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });
  }

  /** Public registration can only ever create a CUSTOMER. */
  createCustomer(input: CreateCustomerInput): Promise<SafeUser> {
    return this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        password: input.passwordHash,
        phone: input.phone,
        role: 'CUSTOMER',
      },
      select: SAFE_USER_SELECT,
    });
  }

  /** Name and phone only. `phone: null` removes the number. Never touches email, role or password. */
  updateProfile(id: string, dto: UpdateProfileDto): Promise<SafeUser> {
    return this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      },
      select: SAFE_USER_SELECT,
    });
  }

  /**
   * Changes the password after checking the current one. A wrong current password is a 400 (not
   * 401), because the person IS signed in: a 401 would make the app think the session expired.
   *
   * Also raises `tokenVersion`, which signs out every other device. Returns the new version so the
   * caller can give THIS device a fresh token.
   */
  async changePassword(id: string, currentPassword: string, newPassword: string): Promise<number> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { password: true } });
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      throw new BadRequestException('Your current password is incorrect');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('Choose a new password that is different from the current one');
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { password: await bcrypt.hash(newPassword, BCRYPT_ROUNDS), tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
    return updated.tokenVersion;
  }
}

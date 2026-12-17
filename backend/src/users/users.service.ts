import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Role } from '../generated/prisma/enums.js';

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
}

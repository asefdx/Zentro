import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles } from '../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

class AdminOnlyController {
  @Roles('ADMIN')
  adminRoute() {}

  openRoute() {}
}

// Look the handlers up on the prototype so the decorator metadata is attached to them.
const handlerOf = (name: 'adminRoute' | 'openRoute') =>
  Object.getOwnPropertyDescriptor(AdminOnlyController.prototype, name)!
    .value as () => void;

function contextFor(handler: () => void, user?: { role: string }) {
  return {
    getHandler: () => handler,
    getClass: () => AdminOnlyController,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('allows a route without @Roles()', () => {
    expect(guard.canActivate(contextFor(handlerOf('openRoute'), { role: 'CUSTOMER' }))).toBe(true);
  });

  it('allows an ADMIN on an admin route', () => {
    expect(guard.canActivate(contextFor(handlerOf('adminRoute'), { role: 'ADMIN' }))).toBe(true);
  });

  it('blocks a CUSTOMER on an admin route', () => {
    expect(() =>
      guard.canActivate(contextFor(handlerOf('adminRoute'), { role: 'CUSTOMER' })),
    ).toThrow(ForbiddenException);
  });

  it('fails closed when there is no user', () => {
    expect(() => guard.canActivate(contextFor(handlerOf('adminRoute')))).toThrow(
      ForbiddenException,
    );
  });
});

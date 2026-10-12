import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from '../../../shared/security/auth-user';
import { AuthService } from '../authentication/auth.service';
import {
  Public,
  RequirePermissions,
} from '../../../shared/security/decorators';
import { AuthGuard } from './auth.guard';
import { PermissionsGuard } from './permissions.guard';

class Sample {
  @Public()
  open() {
    return 'open';
  }

  restricted() {
    return 'restricted';
  }

  @RequirePermissions('story.edit', 'story.review')
  needsTwo() {
    return 'needsTwo';
  }
}

const contextFor = (handler: () => string, request: object): ExecutionContext =>
  ({
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => Sample,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

const editor: AuthUser = {
  id: 'user-1',
  email: 'editor@example.org',
  name: 'Editor',
  roleId: 'role-1',
  roleName: 'Editor',
  permissions: ['story.edit', 'story.review'],
};

describe('AuthGuard', () => {
  const authenticate = jest.fn();
  const guard = new AuthGuard(new Reflector(), {
    authenticate,
  } as unknown as AuthService);

  beforeEach(() => authenticate.mockReset());

  it('lets public routes through without a token', async () => {
    expect(
      await guard.canActivate(
        contextFor(Sample.prototype.open, { headers: {} }),
      ),
    ).toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  it.each([{}, { authorization: 'Basic abc' }, { authorization: 'Bearer' }])(
    'rejects a protected route without a bearer token (%p)',
    async (headers) => {
      await expect(
        guard.canActivate(contextFor(Sample.prototype.restricted, { headers })),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    },
  );

  it('attaches the signed-in user to the request', async () => {
    authenticate.mockResolvedValue(editor);
    const request: { headers: object; user?: AuthUser } = {
      headers: { authorization: 'Bearer good-token' },
    };

    expect(
      await guard.canActivate(contextFor(Sample.prototype.restricted, request)),
    ).toBe(true);
    expect(authenticate).toHaveBeenCalledWith('good-token');
    expect(request.user).toEqual(editor);
  });

  it('passes on the failure when the token is not valid', async () => {
    authenticate.mockRejectedValue(new UnauthorizedException());
    await expect(
      guard.canActivate(
        contextFor(Sample.prototype.restricted, {
          headers: { authorization: 'Bearer bad' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('PermissionsGuard', () => {
  const guard = new PermissionsGuard(new Reflector());

  it('allows routes that need no permission', () => {
    expect(
      guard.canActivate(
        contextFor(Sample.prototype.restricted, { user: editor }),
      ),
    ).toBe(true);
  });

  it('allows a user who holds every required permission', () => {
    expect(
      guard.canActivate(
        contextFor(Sample.prototype.needsTwo, { user: editor }),
      ),
    ).toBe(true);
  });

  it('refuses a user who is missing one of the required permissions', () => {
    const user = { ...editor, permissions: ['story.edit'] };
    expect(() =>
      guard.canActivate(contextFor(Sample.prototype.needsTwo, { user })),
    ).toThrow(ForbiddenException);
  });

  it('refuses when there is no signed-in user', () => {
    expect(() =>
      guard.canActivate(contextFor(Sample.prototype.needsTwo, {})),
    ).toThrow(ForbiddenException);
  });
});

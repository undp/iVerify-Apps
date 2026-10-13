import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from '../../common/auth-user';
import { AuthService } from '../auth.service';
import {
  AllowPendingPasswordChange,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/decorators';
import { GqlExecutionContext } from '@nestjs/graphql';
import { AuthGuard, PASSWORD_CHANGE_REQUIRED } from './auth.guard';
import { PermissionsGuard } from './permissions.guard';

class Sample {
  @Public()
  open() {
    return 'open';
  }

  restricted() {
    return 'restricted';
  }

  @RequireAnyPermission('story.edit', 'user.manage')
  needsOneOf() {
    return 'needsOneOf';
  }

  @RequirePermissions('story.view')
  @RequireAnyPermission('story.edit', 'user.manage')
  needsBoth() {
    return 'needsBoth';
  }

  @AllowPendingPasswordChange()
  changePassword() {
    return 'changePassword';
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
  mustChangePassword: false,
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

  describe('while the user still has a temporary password', () => {
    const pending = { ...editor, mustChangePassword: true };
    const requestWithToken = () => ({
      headers: { authorization: 'Bearer good-token' },
    });

    beforeEach(() => authenticate.mockResolvedValue(pending));

    it('blocks ordinary routes with a code the client can act on', async () => {
      const result = guard.canActivate(
        contextFor(Sample.prototype.restricted, requestWithToken()),
      );

      await expect(result).rejects.toBeInstanceOf(ForbiddenException);
      await expect(result).rejects.toThrow(/change your temporary password/);
    });

    it('blocks ordinary GraphQL calls with the PASSWORD_CHANGE_REQUIRED code', async () => {
      const graphqlContext = {
        ...contextFor(Sample.prototype.restricted, requestWithToken()),
        getType: () => 'graphql',
      } as unknown as ExecutionContext;
      // GraphQL calls keep the request in the context argument
      jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
        getContext: () => ({ req: requestWithToken() }),
      } as never);

      await expect(guard.canActivate(graphqlContext)).rejects.toMatchObject({
        extensions: { code: PASSWORD_CHANGE_REQUIRED },
      });
    });

    it('lets the user change the password', async () => {
      const request: { headers: object; user?: AuthUser } = requestWithToken();

      expect(
        await guard.canActivate(
          contextFor(Sample.prototype.changePassword, request),
        ),
      ).toBe(true);
      expect(request.user).toEqual(pending);
    });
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

  describe('@RequireAnyPermission', () => {
    const userWith = (...permissions: string[]) => ({
      user: { ...editor, permissions },
    });

    it('allows a user who holds any one of the permissions', () => {
      expect(
        guard.canActivate(
          contextFor(Sample.prototype.needsOneOf, userWith('user.manage')),
        ),
      ).toBe(true);
      expect(
        guard.canActivate(
          contextFor(Sample.prototype.needsOneOf, userWith('story.edit')),
        ),
      ).toBe(true);
    });

    it('refuses a user who holds none of them', () => {
      expect(() =>
        guard.canActivate(
          contextFor(Sample.prototype.needsOneOf, userWith('story.view')),
        ),
      ).toThrow(ForbiddenException);
    });

    it('refuses when there is no signed-in user', () => {
      expect(() =>
        guard.canActivate(contextFor(Sample.prototype.needsOneOf, {})),
      ).toThrow(ForbiddenException);
    });

    it('works together with @RequirePermissions: both rules must pass', () => {
      expect(
        guard.canActivate(
          contextFor(
            Sample.prototype.needsBoth,
            userWith('story.view', 'user.manage'),
          ),
        ),
      ).toBe(true);
      expect(() =>
        guard.canActivate(
          contextFor(Sample.prototype.needsBoth, userWith('user.manage')),
        ),
      ).toThrow(ForbiddenException);
      expect(() =>
        guard.canActivate(
          contextFor(Sample.prototype.needsBoth, userWith('story.view')),
        ),
      ).toThrow(ForbiddenException);
    });
  });

  it('refuses when there is no signed-in user', () => {
    expect(() =>
      guard.canActivate(contextFor(Sample.prototype.needsTwo, {})),
    ).toThrow(ForbiddenException);
  });
});

import { AuthUser } from '../common/auth-user';
import { User } from '@iverify/backoffice-db';
import { avatarUrlOf } from '../users/avatar';

export const toAuthUser = (user: User): AuthUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  roleId: user.roleId,
  roleName: user.role.name,
  roleDescription: user.role.description,
  permissions: [...user.role.permissions],
  createdAt: user.createdAt,
  passwordChangedAt: user.passwordChangedAt,
  language: user.language,
  avatarUrl: avatarUrlOf(user),
  mustChangePassword: user.mustChangePassword,
});

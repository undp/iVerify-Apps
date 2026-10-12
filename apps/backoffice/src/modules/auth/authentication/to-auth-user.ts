import { AuthUser } from '../../../shared/security/auth-user';
import { User } from '../users/user.entity';

export const toAuthUser = (user: User): AuthUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  roleId: user.roleId,
  roleName: user.role.name,
  permissions: [...user.role.permissions],
});

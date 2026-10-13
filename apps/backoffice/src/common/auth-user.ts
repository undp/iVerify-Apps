/** The signed-in user as the rest of the API sees it, with the permissions of their role. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  /** While true, only changing the password (and signing out) is allowed */
  mustChangePassword: boolean;
}

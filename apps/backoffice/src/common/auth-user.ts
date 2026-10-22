/** The signed-in user as the rest of the API sees it, with the permissions of their role. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  roleDescription?: string | null;
  permissions: string[];
  /** The next four are filled in when the user is read from the database, which is every signed-in request */
  /** The account's creation date */
  createdAt?: Date;
  /** When the password was last set; null if it never was */
  passwordChangedAt?: Date | null;
  /** The language the interface opens in, if the person chose one */
  language?: string | null;
  /** Where the person's picture is read, or null when they have none */
  avatarUrl?: string | null;
  /** While true, only changing the password (and signing out) is allowed */
  mustChangePassword: boolean;
}

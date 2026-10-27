import { createContext, useContext } from 'react';

/** The signed-in person, as the API describes them. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  roleName: string;
  roleDescription?: string | null;
  /** Where the person's picture is read, or null when they have none */
  avatarUrl?: string | null;
  permissions: string[];
  /** A temporary password has to be replaced before anything else can be done */
  mustChangePassword: boolean;
  /** Member since */
  createdAt?: string;
  /** When the password was last set */
  passwordChangedAt?: string | null;
  /** The language code the person chose for the interface; null follows the default */
  language?: string | null;
}

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

export interface AuthContextValue {
  /** `loading` while a reload is picking the sign-in up again */
  status: AuthStatus;
  user: AuthUser | null;
  signIn(
    email: string,
    password: string,
    keepSignedIn: boolean,
  ): Promise<AuthUser>;
  signOut(): Promise<void>;
  /**
   * Replaces the person's own password. The API ends every other session and answers with new tokens, which
   * replace the ones in use, so the person stays signed in here.
   */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Changes the person's own name or language; `language: null` goes back to the default. */
  /** Chooses the password with the one-time link from an invitation, and signs the person in. */
  acceptInvitation(token: string, password: string): Promise<AuthUser>;
  /** Sets the person's picture from a photo they chose: cut to a square and made small first. */
  changeAvatar(photo: File): Promise<void>;
  removeAvatar(): Promise<void>;
  updateProfile(changes: {
    name?: string;
    language?: string | null;
  }): Promise<void>;
  /** Whether the signed-in person holds the permission. The API checks it again for everything it does. */
  can(permission: string): boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth needs an AuthProvider around it');
  return value;
}

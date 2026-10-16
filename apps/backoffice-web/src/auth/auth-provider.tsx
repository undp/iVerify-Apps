import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { execute } from '../graphql/execute';
import { post } from '../graphql/transport';
import { LoginMutation, LogoutMutation, MeQuery } from './auth-api';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type AuthUser,
} from './auth-context';
import { refreshSession } from './refresh';
import { session } from './session';

/**
 * Keeps who is signed in. On start it picks a sign-in up again from the refresh token the browser kept (a reload
 * must not sign anyone out), and when the session ends for any reason, such as a refresh token the API refused,
 * everything cached for the person is dropped and they are back at the sign-in screen.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>(() =>
    session.refreshToken() ? 'loading' : 'signedOut',
  );
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const stop = session.onCleared(() => {
      setUser(null);
      setStatus('signedOut');
      queryClient.clear();
    });
    return stop;
  }, [queryClient]);

  useEffect(() => {
    if (status !== 'loading') return;
    let current = true;
    (async () => {
      try {
        await refreshSession();
        const { me } = await execute(MeQuery);
        if (current) {
          setUser(me);
          setStatus('signedIn');
        }
      } catch {
        // A refresh the API refused has already ended the session; if it could not be reached, ask again on reload
        if (current) {
          setUser(null);
          setStatus('signedOut');
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [status]);

  const signIn = useCallback<AuthContextValue['signIn']>(
    async (email, password, keepSignedIn) => {
      const { login } = await post(
        LoginMutation,
        { input: { email, password } },
        null,
      );
      session.start(login, keepSignedIn);
      queryClient.clear();
      setUser(login.user);
      setStatus('signedIn');
      return login.user;
    },
    [queryClient],
  );

  const signOut = useCallback<AuthContextValue['signOut']>(async () => {
    const refreshToken = session.refreshToken();
    // Tell the API so the refresh token stops working; leave regardless of whether it could be told
    try {
      if (refreshToken) await execute(LogoutMutation, { refreshToken });
    } catch {
      // nothing more can be done about it here
    }
    session.clear();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      signOut,
      can: (permission) => !!user?.permissions.includes(permission),
    }),
    [status, user, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

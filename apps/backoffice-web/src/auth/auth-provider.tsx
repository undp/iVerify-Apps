import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { deleteAvatar, uploadAvatar } from '../api/avatar-files';
import { execute } from '../graphql/execute';
import { squarePicture } from '../lib/square-picture';
import { applyAccountLanguage } from '../i18n';
import { GraphqlError, post } from '../graphql/transport';
import {
  AcceptInvitationMutation,
  ChangePasswordMutation,
  LoginMutation,
  LogoutMutation,
  MeQuery,
  UpdateMyProfileMutation,
} from './auth-api';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type AuthUser,
} from './auth-context';
import { WRONG_PASSWORD } from './errors';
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
          applyAccountLanguage(me.language);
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
      applyAccountLanguage(login.user.language);
      setStatus('signedIn');
      return login.user;
    },
    [queryClient],
  );

  const acceptInvitation = useCallback<AuthContextValue['acceptInvitation']>(
    async (token, password) => {
      const { acceptInvitation: accepted } = await post(
        AcceptInvitationMutation,
        { input: { token, password } },
        null,
      );
      session.start(accepted, true);
      queryClient.clear();
      setUser(accepted.user);
      applyAccountLanguage(accepted.user.language);
      setStatus('signedIn');
      return accepted.user;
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

  const changePassword = useCallback<AuthContextValue['changePassword']>(
    async (currentPassword, newPassword) => {
      const input = { input: { currentPassword, newPassword } };
      let result;
      try {
        result = await post(
          ChangePasswordMutation,
          input,
          session.accessToken(),
        );
      } catch (error) {
        // Not `execute`: a wrong current password is also an UNAUTHENTICATED answer, and `execute` would send
        // the request again, spending one more of the few attempts the API allows. Only an expired access token
        // (which is not that answer) is refreshed and tried once more.
        if (
          !(error instanceof GraphqlError) ||
          error.code !== 'UNAUTHENTICATED' ||
          error.message === WRONG_PASSWORD
        ) {
          throw error;
        }
        await refreshSession();
        result = await post(
          ChangePasswordMutation,
          input,
          session.accessToken(),
        );
      }
      session.renew(result.changePassword);
      setUser(result.changePassword.user);
    },
    [],
  );

  const updateProfile = useCallback<AuthContextValue['updateProfile']>(
    async (changes) => {
      const { updateMyProfile } = await execute(UpdateMyProfileMutation, {
        input: changes,
      });
      setUser(updateMyProfile);
    },
    [],
  );

  const changeAvatar = useCallback<AuthContextValue['changeAvatar']>(
    async (photo) => {
      await uploadAvatar(await squarePicture(photo));
      setUser((await execute(MeQuery)).me);
    },
    [],
  );

  const removeAvatar = useCallback<
    AuthContextValue['removeAvatar']
  >(async () => {
    await deleteAvatar();
    setUser((await execute(MeQuery)).me);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      acceptInvitation,
      signOut,
      changePassword,
      updateProfile,
      changeAvatar,
      removeAvatar,
      can: (permission) => !!user?.permissions.includes(permission),
    }),
    [
      status,
      user,
      signIn,
      acceptInvitation,
      signOut,
      changePassword,
      updateProfile,
      changeAvatar,
      removeAvatar,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

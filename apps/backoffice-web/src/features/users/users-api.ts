import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type { RolesQuery, UsersQuery } from '../../gql/graphql';
import { execute } from '../../graphql/execute';

export type UserItem = UsersQuery['users'][number];
export type RoleItem = RolesQuery['roles'][number];

/** The texts of a role in one language; `null` goes back to the text of its base language. */
export interface RoleTexts {
  languageCode: string;
  name?: string | null;
  description?: string | null;
}

/** What a person is to the screens: not able to sign in, still on the temporary password, or in use. */
export type UserState = 'active' | 'invited' | 'deactivated';

export const stateOf = (
  user: Pick<UserItem, 'isActive' | 'mustChangePassword' | 'lastLoginAt'>,
): UserState =>
  !user.isActive
    ? 'deactivated'
    : user.mustChangePassword && !user.lastLoginAt
      ? 'invited'
      : 'active';

const UsersDocument = graphql(`
  query Users {
    users {
      id
      email
      name
      roleId
      roleName
      avatarUrl
      isActive
      mustChangePassword
      invitationExpiresAt
      lastLoginAt
      createdAt
      passwordChangedAt
      openStories
    }
  }
`);

const RolesDocument = graphql(`
  query Roles($languageCode: String) {
    roles(languageCode: $languageCode) {
      id
      key
      name
      description
      permissions
      userCount
      translations {
        languageCode
        name
        nameInherited
        description
        descriptionInherited
      }
    }
  }
`);

const PermissionsDocument = graphql(`
  query Permissions {
    permissions {
      name
      group
      description
    }
  }
`);

const CreateUserDocument = graphql(`
  mutation CreateUser($input: CreateUserInput!) {
    createUser(input: $input) {
      purpose
      expiresAt
      emailSent
      link
      user {
        id
        name
        email
      }
    }
  }
`);

const UpdateUserDocument = graphql(`
  mutation UpdateUser($input: UpdateUserInput!) {
    updateUser(input: $input) {
      user {
        id
        name
      }
      # Made and sent in the same step when the email of someone still waiting for a link was changed
      invitation {
        purpose
        expiresAt
        emailSent
        link
        user {
          id
          name
          email
        }
      }
    }
  }
`);

const SetUserActiveDocument = graphql(`
  mutation SetUserActive($id: ID!, $isActive: Boolean!) {
    setUserActive(id: $id, isActive: $isActive) {
      id
      name
      isActive
    }
  }
`);

const ResetUserPasswordDocument = graphql(`
  mutation ResetUserPassword($id: ID!) {
    resetUserPassword(id: $id) {
      purpose
      expiresAt
      emailSent
      link
      user {
        id
        name
        email
      }
    }
  }
`);

const CreateRoleDocument = graphql(`
  mutation CreateRole($input: CreateRoleInput!) {
    createRole(input: $input) {
      id
      key
      name
    }
  }
`);

const UpdateRoleDocument = graphql(`
  mutation UpdateRole($input: UpdateRoleInput!) {
    updateRole(input: $input) {
      id
      name
      permissions
    }
  }
`);

const DeleteRoleDocument = graphql(`
  mutation DeleteRole($id: ID!) {
    deleteRole(id: $id)
  }
`);

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => (await execute(UsersDocument)).users,
  });
}

/** The roles, named in the interface language where the admins wrote the names in it. */
export function useRoles() {
  const { i18n } = useTranslation();
  const languageCode = i18n.resolvedLanguage ?? 'en';
  return useQuery({
    queryKey: ['roles', languageCode],
    queryFn: async () => (await execute(RolesDocument, { languageCode })).roles,
  });
}

export function usePermissions() {
  return useQuery({
    queryKey: ['permissions'],
    queryFn: async () => (await execute(PermissionsDocument)).permissions,
    staleTime: 5 * 60_000,
  });
}

/** A change to users also changes the role counts, the people a story can be given to, and who the screens know. */
const refreshUsers = (queryClient: QueryClient) =>
  Promise.all(
    ['users', 'roles', 'assignable-users'].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  );

/** Add, change, deactivate and reset users; each tells the person what happened, or why not. */
export function useUserActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const failed = (error: unknown) => toast.error(describeError(error, t));

  const create = useMutation({
    mutationFn: (input: { name: string; email: string; roleId: string }) =>
      execute(CreateUserDocument, { input }),
    // The dialog tells the person what happened: the email went out, or here is the link
    onSuccess: () => refreshUsers(queryClient),
  });
  const update = useMutation({
    mutationFn: (input: {
      id: string;
      name: string;
      email: string;
      roleId: string;
    }) => execute(UpdateUserDocument, { input }),
    onSuccess: async (data) => {
      toast.success(
        t('users.dialog.saved', { name: data.updateUser.user.name }),
      );
      await refreshUsers(queryClient);
    },
  });
  const setActive = useMutation({
    mutationFn: (input: { id: string; isActive: boolean }) =>
      execute(SetUserActiveDocument, input),
    onSuccess: async (data) => {
      toast.success(t('users.toggled', { name: data.setUserActive.name }));
      await refreshUsers(queryClient);
    },
    onError: failed,
  });
  const reset = useMutation({
    mutationFn: (id: string) => execute(ResetUserPasswordDocument, { id }),
    onSuccess: () => refreshUsers(queryClient),
    onError: failed,
  });
  return { create, update, setActive, reset };
}

/** Add and remove roles, and change what they can do. */
export function useRoleActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      ['roles', 'users'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const create = useMutation({
    mutationFn: (input: {
      key: string;
      name: string;
      description?: string | null;
      permissions: string[];
      translations?: RoleTexts[];
    }) => execute(CreateRoleDocument, { input }),
    onSuccess: async (data) => {
      toast.success(t('roles.added', { name: data.createRole.name }));
      await refresh();
    },
  });
  const update = useMutation({
    mutationFn: (input: {
      id: string;
      name?: string;
      description?: string | null;
      permissions?: string[];
      translations?: RoleTexts[];
    }) => execute(UpdateRoleDocument, { input }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (role: { id: string; name: string }) =>
      execute(DeleteRoleDocument, { id: role.id }),
    onSuccess: async (_data, role) => {
      toast.success(t('roles.deleted', { name: role.name }));
      await refresh();
    },
    onError: (error) => toast.error(describeError(error, t)),
  });
  return { create, update, remove };
}

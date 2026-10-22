import { graphql } from '../gql';

export const LoginMutation = graphql(`
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      accessToken
      refreshToken
      user {
        id
        email
        name
        roleName
        roleDescription
        avatarUrl
        permissions
        mustChangePassword
        createdAt
        passwordChangedAt
        language
      }
    }
  }
`);

export const RefreshMutation = graphql(`
  mutation RefreshTokens($refreshToken: String!) {
    refreshTokens(refreshToken: $refreshToken) {
      accessToken
      refreshToken
      user {
        id
        email
        name
        roleName
        roleDescription
        avatarUrl
        permissions
        mustChangePassword
        createdAt
        passwordChangedAt
        language
      }
    }
  }
`);

export const ChangePasswordMutation = graphql(`
  mutation ChangePassword($input: ChangePasswordInput!) {
    changePassword(input: $input) {
      accessToken
      refreshToken
      user {
        id
        email
        name
        roleName
        roleDescription
        avatarUrl
        permissions
        mustChangePassword
        createdAt
        passwordChangedAt
        language
      }
    }
  }
`);

export const LogoutMutation = graphql(`
  mutation Logout($refreshToken: String!) {
    logout(refreshToken: $refreshToken)
  }
`);

export const MeQuery = graphql(`
  query Me {
    me {
      id
      email
      name
      roleName
      roleDescription
      avatarUrl
      permissions
      mustChangePassword
      createdAt
      passwordChangedAt
      language
    }
  }
`);

export const UpdateMyProfileMutation = graphql(`
  mutation UpdateMyProfile($input: UpdateMyProfileInput!) {
    updateMyProfile(input: $input) {
      id
      email
      name
      roleName
      roleDescription
      avatarUrl
      permissions
      mustChangePassword
      createdAt
      passwordChangedAt
      language
    }
  }
`);

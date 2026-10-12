# Backoffice API

NestJS app for the iVerify Backoffice: PostgreSQL through TypeORM and a code-first GraphQL API.

## Run it locally

```bash
cp apps/backoffice/.env.example .env.backoffice   # then edit the secrets
npm run db:up                                      # PostgreSQL on localhost:5434
npm run backoffice                                 # http://localhost:3336/graphql
```

On start the app runs pending migrations, creates the four default roles if they are missing and, on an
empty database, creates the first Admin from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`.
In development the GraphQL schema is also written to `apps/backoffice/schema.gql`.

## Database

| Command                                               | What it does                                    |
| ----------------------------------------------------- | ----------------------------------------------- |
| `npm run db:migration:generate -- <path/to/Name>`     | Writes a migration from the entity changes      |
| `npm run db:migrate` / `npm run db:migrate:revert`    | Runs or reverts migrations by hand              |

New migrations go in `src/shared/database/migrations` and must be added to the list in `migrations/index.ts`
(the app is bundled, so migrations are listed explicitly).

## Auth

- `login`, `refreshTokens` and `logout` mutations and a `me` query. Access tokens last 15 minutes; refresh tokens
  7 days and work once. Using a refresh token a second time revokes all sessions of that user.
- Every route needs an access token unless it is marked `@Public()`. Use `@RequirePermissions('story.edit')` on a
  resolver to require permissions; they are read from the user's current role on every request.
- Passwords are hashed with scrypt. The credential check sits behind the `CredentialsVerifier` interface so another
  user source can be swapped in.
- Roles and their permissions are data. The list of permissions is in `src/shared/security/permissions.ts`.

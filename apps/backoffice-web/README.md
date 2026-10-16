# Backoffice web

React frontend for the iVerify Backoffice: Vite, React Router, React Query, i18next and Tailwind CSS, talking to the
backoffice GraphQL API.

## Run it locally

```bash
npm run backoffice        # the API on http://localhost:3336 (see apps/backoffice/README.md)
npm run backoffice-web    # the app on http://localhost:5173
```

In development Vite forwards `/graphql` to the API, so the app and the API share an origin and no CORS set-up is
needed. Set `VITE_API_URL` only if the API is somewhere other than `/graphql` on the same host.

## GraphQL types

Operations are written with `graphql(...)` from `src/gql` and sent with `execute()` from `src/graphql/execute.ts`,
which returns typed data:

```ts
const HealthQuery = graphql(`
  query Health {
    health {
      status
    }
  }
`);
const data = await execute(HealthQuery); // data.health.status is typed
```

`src/gql` is generated from `apps/backoffice/schema.gql` by GraphQL Code Generator and is not committed. Build,
serve, test, lint and typecheck regenerate it first; run `npx nx run backoffice-web:codegen` to refresh it by hand
after the API schema changes. Because CI type-checks against the committed schema, an API change that breaks a
screen fails the pull request.

## Commands

| Command                           | What it does                                   |
| --------------------------------- | ---------------------------------------------- |
| `npx nx test backoffice-web`      | Vitest with Testing Library, in jsdom          |
| `npx nx typecheck backoffice-web` | TypeScript check (Vite builds do not check)    |
| `npx nx lint backoffice-web`      | ESLint, with the React hooks and refresh rules |
| `npx nx build backoffice-web`     | Production build in `dist/apps/backoffice-web` |

## Deployment

`Dockerfile` serves the build with unprivileged nginx on port 8080 (`nginx.conf`): every unknown path returns
`index.html` for client-side routing, hashed assets are cached for a year and `index.html` is never cached. Build the
image from the repository root after `npx nx build backoffice-web`.

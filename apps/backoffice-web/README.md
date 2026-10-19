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

## Design and theme

The design is the Figma file "iVerify BackOffice" (read only: nothing here ever changes it). Its Branding frame gives the
colours and the screens give the type, sizes and status colours; they are all in `src/styles/theme.css` as Tailwind
tokens, so a component uses `bg-primary`, `text-text-muted`, `border-line`, `bg-status-review-bg` and the like and never a
colour value. The scales keep the names of the Branding frame (`azure-50..900`, `navy-50..900`, `slate-50..900`,
`primary-brand`, `brand-navy`, `slate-pupil`, `surface-bright`, `success`, `warning`, `error`, `info`). Tailwind's own
defaults already match the design for radii (4, 6, 8 and 12 px), the input shadow, heading tracking (`tracking-tight`) and
the uppercase labels (`tracking-wider`). The type is Inter, served from the app (`@fontsource-variable/inter`), not from
a CDN. The header is 64 px (`h-header`) and the sidebar 240 px (`w-sidebar`).

Assets come from the design too (`src/assets`): they are saved into the app, because the links Figma gives expire. The
design is also available as exported images (one per screen), which are the visual target for each screen.

## Structure

| Folder           | What it holds                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/auth`       | The sign-in session, the token refresh, the `AuthProvider` (`useAuth`) and the `RequireAuth` route guard               |
| `src/graphql`    | `execute()` for every screen's requests (sends the token, refreshes it once when it has expired); `transport.ts` below |
| `src/layout`     | The frame of every screen: header, side navigation (what a person may not use is not shown), language picker           |
| `src/pages`      | The screens; the ones in the design that are not built yet are `PlaceholderPage`s                                      |
| `src/routes.tsx` | Every route, with the permission each needs                                                                            |
| `src/locales`    | English, French and Spanish text. The French and Spanish of the navigation need a native review                        |

**Signing in.** The access token lives in memory; the refresh token is kept in `localStorage` when "Keep me signed in on
this device" is ticked and in `sessionStorage` otherwise, so a reload keeps the person signed in. Requests that find the
access token expired share one refresh (the API treats a refresh token used twice as theft). A refused refresh ends the
session and sends the person to `/login`; being offline does not. A person with a temporary password can only reach
`/change-password`.

## Component kit

The shared pieces every screen uses are in `src/components` (import from `../components`): Button, TextField, Textarea,
Select, Checkbox, FormField, StatusBadge and Badge, VerdictBadge, Chip, CategoryChip, Avatar, DataTable, Pagination,
FilterBar, DateRangeField, StatCard, Dialog, RowMenu, Tabs, Stepper, ProgressBar, Toast (`useToast`), EmptyState,
Skeleton, Spinner, PageHeader and ErrorBoundary. They hold no text of their own beyond `common.*` in the locale files;
the caller passes translated words. Dialogs, menus, selects, checkboxes and tabs are Radix primitives styled with the
theme tokens.

**Playground.** Run `npx nx dev backoffice-web` and open `/dev/components` to see every component in every state. It
needs no sign-in, exists in development only and is not part of a production build. `?dialog` opens the dialog on load.

The amber "Unverified" and grey "Baseless" verdict gauges are drawn to match the four the design exports; replace them
when the design's own SVGs arrive. The date range field takes typed dates (2026-06-25) as the design shows them; a
calendar pop-up is not built yet.

## Sign-in and account screens

`/login` (the form and the product panel), `/change-password` (where a temporary password is replaced; no navigation)
and `/profile` (details, language, password). The password form is shared (`src/auth/password-form.tsx`): the button
waits for the four rules of the design and a matching confirmation, but the API only insists on the length (10 to 128
characters), so the other three rules are advice. The change goes through `post`, not `execute`: a wrong current
password is also an `UNAUTHENTICATED` answer and `execute` would send it twice, spending one more of the few attempts
the API allows.

Not built because the API cannot do it yet: the "Edit" link for the name, keeping the default language with the
account (it is kept on this device), "Last changed" and "Member since", and the role's description. "Forgot password"
tells the person to ask an administrator, since the API has no reset by email.

The favicon is the mark of the logo without the wordmark (`public/favicon.svg`, with a 32 px and a 180 px PNG).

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

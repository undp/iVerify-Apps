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
colours and the screens give the type, sizes and status colours; they are all in `libs/theme/src/theme.css` (shared with the emails) as Tailwind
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
session and sends the person to `/login`; being offline does not. The first Admin, who has a bootstrap password, can only reach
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

`/login` (the form and the product panel), `/change-password` (where the bootstrap password is replaced; no navigation), `/invite/:token` (the one-time link in the invitation email: the person chooses a password and is signed in; a used, expired or unknown link says so)
and `/profile` (details, language, password). The password form is shared (`src/auth/password-form.tsx`): the button
waits for the four rules of the design and a matching confirmation, but the API only insists on the length (10 to 128
characters), so the other three rules are advice. The change goes through `post`, not `execute`: a wrong current
password is also an `UNAUTHENTICATED` answer and `execute` would send it twice, spending one more of the few attempts
the API allows.

The Edit link changes the name, the default language is kept with the account (and opens the interface in it at the
next sign-in), and the profile shows "Member since", the role with what it allows, and when the password was last
changed (`updateMyProfile`, and the extra fields of `me`). "Forgot password" tells the person to ask an administrator,
since the API has no reset by email.

The favicon is the mark of the logo without the wordmark (`public/favicon.svg`, with a 32 px and a 180 px PNG).

## Screens connected to the API

Every screen but the tipline settings uses the API: sign-in, the profile, Users, User roles, Role permissions, Intake
(with Admit, Reject and Restore), Rejected intakes, Stories, Archived stories, the Dashboard, the story workspace
(Research, Writing, Editorial review, Final approval and the published view) and the Configurations tabs (verdicts,
categories, intake and review criteria, languages and story settings). A connected
screen keeps its queries and mutations in a `*-api.ts` file next to it (typed from `schema.gql` by `codegen`), the
lists of categories, verdicts, people and criteria in `src/api/lookups.ts`, and says what went wrong in words
(`src/api/errors.ts`).

The tests of these screens run against a small in-memory API (`src/test/fake-api.ts`) that replaces `execute`, so
a screen is tried with its real operations. To try the screens against a real back office on a spare port, start it
and run `API_URL=http://localhost:3399 npx vite --config apps/backoffice-web/vite.config.mts --port 5190`.

The story workspace keeps what is being written in one form shared by the steps (`story-draft.tsx`): saving sends only
what changed with the version that was being looked at, so a save over someone else's is refused and not lost, and
leaving with unsaved text asks first. The ticks of the review checklist are saved one after the other, each with the
whole set. A story's picture is fetched and sent with the access token (`story-image.ts`), since an `<img>` cannot send
it. Publishing is done in the background by the back office, so the published view asks again every few seconds until
the website has the story or the attempt has failed.

The share card of a published story (`share-card.ts`, `share-card-dialog.tsx`) is drawn on a canvas in the browser and
saved as a PNG: no server and no library. It comes in a square (1080 × 1080) and a tall (1080 × 1920) size. The picture is
fetched with the access token, the logo is the app's own SVG with its theme colours written in, and the text is set in Inter
(the card waits for the font to load). Long texts first shrink together to 72% of their size, then are cut line by line with
"…" (the headline first, then the finding and the claim), so the card always fits. The words on it follow the interface
language; "What we found" starts as the story's summary and is not saved. A story without a picture gets a plain pale block
in its place (not the default thumbnail of the website).

A story ends as published or archived, so the screens treat the API's UNPUBLISHED status as final approval: a story taken
off the website shows the final approval step again (with why it was taken off), is listed as "Final approval", and
publishing it again first returns it to final approval, which the API requires, and then publishes it.

Research holds the methodology and the research notes, as in the design; the claim, the picture with its alt text, the
summary, the justification and the evidence are written in step 2.

The justification can hold pictures, added from the editor's toolbar with a required alt text. Only pictures of the story
itself are kept when a text is pasted. Their addresses need the sign-in, so the editor and the previews draw them from
local copies.

Evidence is a list of references (type, date, title, link, notes and an optional photo, video, recording or PDF), numbered so
the justification can cite them as [1]. A video or a recording has a player, in the list and, for the files that came with a
claim, on the intake; a PDF opens in a new tab. "Use frame from claim" makes the picture of the story from a photo or video the claim came with. Archiving
takes an optional reason, and the approval step says who gave the verdict.

The final quality check is the third checklist of the Configurations (like the intake and review ones) and is ticked in
step 4; publishing waits for every item. Research and Writing are editable only while the story is Pending or In Progress:
in review, in final approval, published or taken off the site their fields are read only, with a note saying why and how to
get the story back. The person in the top bar opens a menu with Profile and Log out.

What the API cannot give yet, and the screens leave out until it can: how many social accounts a story was shared on, the
sender's trust score, and the length of an attachment.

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

## Phones, tablets and browsers

Supported: Safari 16.4 and later (macOS 13.3, iOS 16.4), and current Chrome, Edge and Firefox. Tailwind 4 sets the floor.

The layout changes at two widths: below 768 px is a phone, from 1024 px a wide window, and between them a tablet.
The navigation is the full sidebar on a wide window, a ribbon of icons on a tablet (the person can fold or open it on
either, and it is remembered), and a drawer behind a handle on the left edge on a phone. On a phone `DataTable` draws
each row as a card, `FilterBar` keeps the search box in the page with a button that opens the other filters in a sheet,
and the text of fields is 16 px, so Safari on an iPhone does not zoom in on them. `Dialog` is centred between margins
of the window, not by a width taken from the screen. Components ask for a phone with `useMediaQuery(PHONE)`
(`hooks/breakpoints.ts`); Tailwind's `sm`, `md` and `lg` do the rest.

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

## Users, roles and permissions

Users shows what the API knows (state is worked out from it: deactivated, invited while the one-time link has not
been used, otherwise active; open stories; last login, or "Invite sent" with when the link expires). Add user emails the person a
link to choose their own password; when no email goes out the admin is shown the link once to pass on. Send password reset
link (Resend invitation for someone who has not signed in yet) does the same. User roles lists
the roles with their fixed key; a role is added or edited with a key (fixed once made), a name and a description, with a
Language support tab for the other languages, and its permissions are set in Role permissions. Role names show in the
interface language everywhere (the lists and the grid; the top bar and the profile show the person's own role in the language
kept on their account).

The permission grid has one column per capability of the design and each stands for permissions of the API
(`features/users/permission-columns.ts`): a column is ticked when the role holds all of them, and changing it adds or
removes all of them, leaving the rest alone. Permissions with no column (API keys, the logs, importing stories,
configuration) are not changed from the grid. "Unowned records visibility" is `story.view_all`: without it a person
sees, and can edit, only the stories assigned to them.

## Profile picture, notifications and the period picker

- **Picture.** Profile has Add / Replace / Remove photo. A chosen photo is cut to a square from its middle and brought down to
  256 pixels in the browser (WebP, or JPEG where the browser cannot make WebP) before it is sent. The picture is an address on
  the API that needs the sign-in, so it is fetched with the access token and shown from a local address
  (`useProtectedFile`), in the top bar, on Profile and in the users list; initials show while there is none.
- **Notifications.** The bell in the top bar counts what is unread (looks again every minute) and lists the latest; choosing
  one opens its story and marks it read, and "Mark all as read" clears the count.
- **Period.** The time period filter of Stories and Intake is a button that opens shortcuts (last day, last week, last two
  weeks, last month; each ends today) beside a calendar: two clicks make a period, "Any time" clears it. Dates are kept as
  YYYY-MM-DD in the person's own time zone (`lib/date-range.ts`).
- **Stories** can also be filtered by tipline, the channel the story's intake came through.

## Files of a claim

The files a claim came with are shown in the intake windows and on the Research step. Under an image, "Search this image"
offers Google Lens and TinEye: an image on the web opens in the tool by its address; an image kept from a tipline is private,
so it is never sent from here and a window offers to download it and open the tool's upload page (`components/image-search.tsx`).

## Story filters

Stories and Archived stories filter by search, category, verdict, tipline, tag and time period; Stories also by status and,
for those who may assign, by assignee. The dates are when the story was created, except with the status Published chosen,
when they are the publishing dates and the field is labelled so.

## Saved filters

Intake and Stories list their saved filters as links under their entry in the navigation (`layout/sidebar.tsx`), each with
the colour it was given. A link opens the list with the filters in its address, which is where the lists keep their filters
(`hooks/use-list-state.ts`); the folder whose filters are the ones in the address shows as the current page. Someone with
`config.manage` gets a **Save filter** button at the right end of the filter row (not on the rejected intakes and archived
stories lists). It opens a dialog for the folder name and a colour, and a Language support tab for the name in the other
languages, like the other settings (`features/saved-filters`). A time period that is one of the shortcuts (last day, week, two
weeks, month) is saved as that shortcut, so it keeps meaning "the last week" whenever the folder is opened; a period picked by
hand is saved as its dates (`lib/saved-filters.ts`). Configurations has a Saved filters tab to rename, recolour, translate or
remove them.

## Dashboard period

The period picker (today, this week, this month, this year; kept in the address as `?period=`) names the page and sets
how far back "Published" counts: the stories that went on the website since the start of the period (`storyCounts(from)`,
by when the website received the story). Pending, In progress and Ready for review are how things stand now, as in the
design, and the list is the six stories changed last (`updatedFirst`).

## Configurations

Verdicts, categories and both checklists can be put in another order with the handle of a row (drag it, or focus it and
use the arrow keys); the order is shown at once and confirmed by the API.

Each tab reads its list for the admin form (every language's text, and whether it is written or inherited from the
base language) and saves with the same operations the API offers; what a dialog cannot save is said in its own words.
The Language support tabs of the dialogs list every language but English, so a language added in Languages shows up
there at once. A verdict's icon is sent after the verdict is saved; without one a gauge in the verdict's colour is
used. A category shows how many stories are filed under it (archived ones too, since those stop it from being
removed). Story settings keeps 1.91:1 as 191 to 100, and takes a ratio of its own as two whole numbers. The default
thumbnail is fetched with the access token, like a story's picture.

The Tipline tab is the settings of the WhatsApp tipline. Platforms asks the API whether WhatsApp works (the token and
number are set where the back office is deployed, so the screen only reports: online, offline with the reason, or not
set up with what to set), shows the entry point and a QR code drawn in the browser (the `qrcode` package; nothing is sent
to anyone to make it), and pauses the bot. Messenger is not built. Main Menu is an ordered list of options (up to 10): one
asks for a claim, the others answer with a text; Bot Content & Translations edits the messages the bot sends. Both take
a text per language like the verdicts do.

A file the tipline kept for an intake (`/tipline/media/...`) is shown in the Admit dialog and the story's request card
from the API with the access token (`api/protected-file.ts`), as story pictures are.

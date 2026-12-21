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

## Layout

One Nest module, `AppModule`. Each feature is a folder holding its resolver (or controller, for REST routes),
service and DTOs, plus a `<feature>.providers.ts` that lists what `AppModule` registers. The folders are not Nest
modules of their own.

```
src/
  main.ts, app.module.ts
  config/      environment loading and validation
  database/    the data source for the TypeORM CLI (the entities and migrations are in libs/backoffice-db)
  common/      @Public, @RequirePermissions, @CurrentUser, AuthUser, the permission list, GraphQL setup
  health/      GET /health and the health query
  auth/        login, refresh, logout, me; token and password services; the global guards; start-up seeding
  users/       users
  roles/       roles and the default roles
  languages/   the languages and their base-language chains
  translations/ per-language texts of configurable records, and the lookup that falls back through the chain
  verdicts/    the verdict list (icon, colour, order, translated name and description)
  criteria/    the intake, review and final quality check checklists
  categories/  the topics stories are filed under
  media/       a story's picture and the default thumbnail, and the shape they are cropped to
  storage/     where files are kept (an S3 bucket); nothing else knows it is S3
  mail/        sending email over SMTP
  notifications/ the emails the platform sends: to the person who sent a claim in, the daily digest, and the invitation links;
                 `email-layout.ts` is the look they share (a new email is a `renderEmail` call with a body made of its parts),
                 with the colours read from the web app's theme (`libs/theme`)
  tipline/     the tipline settings (channel switches, menu, messages, status) and the files people sent
  publishing/  sending stories to the public site and taking them off: the queue, the worker, the publication state
  wordpress/   the WordPress bridge: everything that is specific to WordPress
  intake/      the intakes triage writes to the database: their list, similar submissions, rejection and restore
  stories/     admitting an intake into a story, assignment, the report, review, verdict, archive
```

A feature injects repositories only for the entities it owns, and goes through the owning feature's service for
anything else.

## Docker image and CI

**Image.** Build the app, then the image, from the repository root:

```bash
npx nx build backoffice --configuration=production
docker build -f apps/backoffice/Dockerfile -t backoffice .
docker run -p 3336:3336 --env-file .env.backoffice backoffice
```

- It is about 80 MB, runs as an unprivileged user (`iverify`) that cannot change the app's files, listens on port
  3336 (`PORT`) and reports `healthy` through a built-in health check on `GET /health`.
- Settings come from the environment (see `.env.example`). At start-up it applies pending migrations, creates the
  default roles and, on an empty database, the first Admin. `docker stop` shuts it down cleanly in under a second.
- It runs in production mode: GraphQL introspection is off and the schema is not written to a file.
- Inside a container `DATABASE_HOST` must be an address the container can reach, not `localhost`
  (`host.docker.internal` on Docker Desktop).
- The built app brings its own `package.json` and lockfile, so the image installs exactly the versions pinned in the
  repository lockfile. A few packages are loaded at run time and cannot be seen by the build (the PostgreSQL driver,
  the Express adapters); they are listed in `apps/backoffice/package.json` so they end up in that list. If a new
  package is only loaded by name at run time, add it there.
- `.dockerignore` keeps `node_modules`, `.git`, settings files and local test files out of every image build.

**CI** (`.github/workflows/ci.yml`) runs on pull requests and on every branch except `main`, with a PostgreSQL service:

1. lint, test and build every project;
2. apply all migrations to an **empty** database;
3. fail if the entities need a migration that has not been written (the same check as
   `npm run db:migration:generate`, which must report "No changes");
4. build the backoffice image, start it on a new database and check that `/health` answers and the first Admin can
   sign in.

When a change to an entity fails step 3, run `npm run db:migration:generate -- libs/backoffice-db/src/lib/migrations/<Name>`
and add the new class to `libs/backoffice-db/src/lib/migrations/index.ts`.

## Database

| Command                                            | What it does                               |
| -------------------------------------------------- | ------------------------------------------ |
| `npm run db:migration:generate -- <path/to/Name>`  | Writes a migration from the entity changes |
| `npm run db:migrate` / `npm run db:migrate:revert` | Runs or reverts migrations by hand         |

The data layer is the shared library **`libs/backoffice-db`** (`@iverify/backoffice-db`), because the triage service
writes to the same tables: every entity (`src/lib/entities`, listed in `entities/index.ts`), every migration
(`src/lib/migrations`, listed in `migrations/index.ts`; the apps are bundled, so both are listed explicitly), the
naming strategy and the connection settings. **Only the backoffice runs the migrations**; triage connects to the schema
they made. A migration that changes a table triage uses must keep the library's intake recorder and tipline store
working, which `npx nx run backoffice-db:test-db` checks against a migrated database (CI runs it).

**The triage role.** The migrations make the PostgreSQL role triage connects with (`triage`), without a login, and
grant it only what it needs. They grant it in the same migrations as the tables, so a change that gives triage a new
table or column grants it there too. Each deployment then switches the login on, once, with the password from its
secrets: `ALTER ROLE triage LOGIN PASSWORD '...'`. Locally, set `TRIAGE_DATABASE_PASSWORD` before the migrations
run and they do it. Making a role needs `CREATEROLE`: where the backoffice's database user does not have it, make the
role first as a user who does (`CREATE ROLE triage NOLOGIN`), and the migration only grants.

## Auth

- `login`, `refreshTokens` and `logout` mutations and a `me` query. Access tokens last 15 minutes; refresh tokens
  7 days and work once. Using a refresh token a second time revokes all sessions of that user.
- Every route needs an access token unless it is marked `@Public()`. Use `@RequirePermissions('story.edit')` on a
  resolver to require permissions; they are read from the user's current role on every request.
- Passwords are hashed with scrypt. The credential check sits behind the `CredentialsVerifier` interface so another
  user source can be swapped in.
- Roles and their permissions are data. The list of permissions is in `src/common/permissions.ts`.

## Users

Admins (the `user.manage` permission) manage users through GraphQL: `users`, `user(id)`, `roles`, `createUser`,
`updateUser`, `setUserActive` and `resetUserPassword`.

- **One-time links.** `createUser` makes a user with no password and sends them a link (`<APP_URL>/invite/<token>`) by email
  to choose their own; `resetUserPassword` does the same for someone who has signed in before, and invalidates their
  password and sessions until the link is used. The link works once and expires after `INVITATION_TTL_DAYS` (7 by default,
  1 to 30). Only a hash of the secret is stored, and a newer link replaces an unused older one. `APP_URL` is the address
  people reach the back office at (the first of `CORS_ORIGINS` when not set). When email is not set up, or the mail server
  refuses it, `emailSent` is false and the `link` is returned to the admin once, to pass on; otherwise `link` is null.
  `users` shows `invitationExpiresAt` for a link that is waiting.
- **Using the link.** The public query `invitation(token)` says whether a link is `VALID`, `EXPIRED`, `USED` or `UNKNOWN` (and
  whose it is, only when valid). The public mutation `acceptInvitation(token, password)` chooses the password, signs the
  person in (tokens, as `login` does) and uses the link up; two requests at once cannot both succeed. Both are rate limited.
  A deactivated user cannot be sent a link.
- **First sign-in.** The first Admin created from `BOOTSTRAP_ADMIN_*` has `mustChangePassword: true`. Until they call
  `changePassword`, every call except `me`, `changePassword` and `logout` fails with the error code
  `PASSWORD_CHANGE_REQUIRED`. Changing the password ends all their other sessions and returns a fresh pair of tokens.
- **Lock-out guard.** Deactivating the last active user who can manage users, or moving them to a role that cannot,
  is refused. Deactivating or resetting a user also ends their sessions.
- **Default roles** are created once, on a fresh install, and then belong to the admins: renamed or removed roles are not brought back.
- **A person's picture.** Anyone signed in sends their own as the body of `PUT /users/me/avatar` (PNG, JPEG or WebP up to
  512 KB, with its type as Content-Type; the first bytes must match the type, and an SVG is refused), and takes it away with
  `DELETE /users/me/avatar`. `avatarUrl` on `me`, `AuthUser` and the users list is the address of the picture
  (`/users/<id>/avatar?v=<time>`, a new address for each new picture), which `GET` serves to anyone signed in, never to the
  public. It is kept in the database, like verdict icons. The web app cuts a photo to a square of at most 256 pixels before
  it sends it, so a picture is a few kilobytes.

## Rate limiting

Wrong passwords and request floods are limited. Every limit is an environment setting (see `.env.example`;
times are in seconds), and the values below are the defaults.

| What is counted                                       | Default limit   | When it is passed                                      |
| ----------------------------------------------------- | --------------- | ------------------------------------------------------ |
| Failed logins for one email from one IP address       | 5 in 15 minutes | That email from that address is blocked for 15 minutes |
| Failed logins for one email from any address          | 20 in 1 hour    | Login for that email is blocked for 15 minutes         |
| Wrong current passwords in `changePassword`, per user | 5 in 15 minutes | That user cannot change the password for 15 minutes    |
| Login requests per IP address                         | 30 per minute   | Further logins are refused until the minute is over    |
| All requests per IP address                           | 300 per minute  | Further requests are refused until the minute is over  |

- A blocked call fails with the GraphQL error code `TOO_MANY_REQUESTS`, the same generic message every time, and
  `retryAfterSeconds` in the error extensions. Unknown emails are counted and answered exactly like real ones.
- An attempt is counted before the password is checked and the count is cleared when the login works, so parallel
  guesses are counted exactly and a blocked attempt costs almost nothing. A successful login clears the counters of
  that email; resetting a user's password as an admin lifts any block on them.
- The failed login counters live in PostgreSQL (table `failed_attempts`, keys are hashes, so no emails or addresses
  are stored) and are shared by every running instance. The two per address limits are kept in memory per instance.
- The health check (`GET /health` and the `health` query) is not limited.
- **Behind a load balancer set `TRUST_PROXY_HOPS=1`.** Otherwise every client looks like the load balancer and
  they all share one limit. It is `0` by default, and the app logs a warning at start-up in production while it is `0`.
- Testing tip: the login request limit also applies to automated test runs. Raise `LOGIN_IP_MAX_REQUESTS` in
  `.env.backoffice` if a suite signs in more than 30 times a minute.

## Audit log and security log

Two separate logs, because they differ in volume, privacy, how long they are kept and who reads them.

|           | Audit log (`audit_events`)                                                                                                               | Security log (`security_events`)                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| What      | Changes people make: users created, edited, deactivated or reset; roles created, changed or deleted (stories and publishing will follow) | How people get in or are kept out: logins, failed logins, blocks, password changes, logouts, refresh token reuse |
| Read with | `auditEvents` and the `audit.view` permission                                                                                            | `securityEvents` and the `security.view` permission                                                              |
| Kept      | For good                                                                                                                                 | `SECURITY_LOG_RETENTION_DAYS` days (default 180), then deleted at start-up and every hour                        |
| Holds     | Who (id, name and email as they were, IP), what, which record, why where a reason is asked, and what changed                             | The account when there is one, the IP, and a few facts such as which limit blocked a login                       |

- **Append-only.** The database refuses to update, delete or truncate an audit event, and to update a security
  event (security events can only be deleted by the retention clean-up). This protects against mistakes in the
  app; someone who owns the database can still drop the triggers.
- **Written with the change.** Each audit event is saved in the same database transaction as the change it
  describes, so a change cannot be saved without its record, and a record cannot exist for a change that failed.
  Changes that do nothing (the same name again) are neither saved nor recorded, and a change the lock-out guard
  refuses leaves no record. The security log is written on a best-effort basis: if it cannot be written the
  request still goes ahead and the problem is logged.
- **Never recorded:** passwords, invitation links, hashes and tokens. The text typed as the email in a failed
  login is not stored either, since people sometimes type a password there: a failed login for an unknown email
  is recorded with no account, only the IP. A block is recorded once, when it starts, not for each refused attempt.
- **Reading.** Both queries take an optional filter and `page: { limit, offset }` (up to 200, default 50), return the
  newest first and report the `total`. Audit filters: `entityType`, `entityId` (the history of one record), `actorId`,
  `action` (exact, or a prefix ending in a dot such as `user.`), `from` and `to`. Security filters: `type`, `userId`,
  `ip`, `from` and `to`. `changes` and `details` are JSON.
- **Writing from new code.** Call `AuditService.record({ by, action, entityType, entityId, reason?, changes? }, manager)` inside
  the transaction that makes the change, with `by` from the `@CurrentCaller()` parameter. Use `noun.verb` action names.
- **Existing installs.** The migration gives `audit.view` and `security.view` to every role that can already manage
  roles (they could grant themselves anything). A fresh install gets them through the default Admin role.

## Roles and permissions

Roles are data; the list of permissions is in `src/common/permissions.ts`. Users with `role.manage` run the
permission grid through GraphQL: `permissions` (every permission with its group and description), `roles` (with
permissions and how many users have each; also readable with `user.manage`, to choose a role for a user),
`createRole`, `updateRole` (rename, describe, or replace the permissions) and `deleteRole`.

- Role names are unique, ignoring upper and lower case. `updateRole` takes the complete list of permissions the role
  should have afterwards. Unknown or repeated permissions are refused.
- **Role names in other languages.** `name` and `description` of a role are its English texts (names stay unique); the other
  languages are kept like those of verdicts. `createRole` and `updateRole` take `translations` (`languageCode`, `name`,
  `description`; null or empty goes back to the base language's text), `roles(languageCode)` gives the names and
  descriptions as that language shows them (English where it has none) and each role lists every language's texts for the
  admin form. `me` gives the signed-in person's own role in the language kept on their account. The four delivered roles come
  with French and Spanish names.
- Changes apply at once: permissions are read from the role on every request, so no one has to sign in again.
- **Lock-out guard.** A change is refused when it would leave no active user holding `user.manage` or `role.manage`
  through any role. This covers taking the permission out of a role, moving or deactivating the last holder, and
  deleting. A role that still has users cannot be deleted.

## Languages and configurations

Everything an admin can configure and that users read in their own language (verdicts, the three checklists, later
categories) keeps its texts in one `translations` table: one row per language, record and field. Writing needs
`config.manage`; reading needs only a signed-in user, except `languages`, which is public so the sign-in screen can
offer a choice.

- **Languages.** English, French and Spanish are delivered and cannot be changed or removed. An admin can add a language
  (`createLanguage`) with a code such as `pt-cv`, a name and a **base language**. `updateLanguage` changes the name or
  base. A base that would make a loop is refused, and a language that is the base of another cannot be removed. Removing
  a language removes the texts written in it.
- **Lookup.** A language uses its own text for a field; where it has none, its base language's, then that language's base,
  and so on up to English. An unknown language code gives English. Queries take `languageCode` and return the resolved text.
- **Admin form.** Each record also returns `translations`: one entry per language with its text and an `inherited` flag,
  so the form can show which texts are not yet written. In a mutation, a field that is left out is kept, and `null` or an
  empty string takes the language's own text away so it inherits again. The English text of a required field
  (a verdict's name, a checklist item's text) cannot be removed.
- **Verdicts.** Delivered: True, Half True, Unproven, Misleading, False and Harmful, each with a colour and no icon
  until one is uploaded. Admins can add, edit, reorder (`reorderVerdicts` takes every id once) and delete them;
  positions stay 1..n without gaps. Name is up to 100 characters, description up to 500.
- **Verdict icons** are uploaded image files, kept in the database. Send the file as the body of
  `PUT /verdicts/:id/icon` with its image type as the `Content-Type` (needs `config.manage`); `DELETE` removes it.
  PNG, JPEG, WebP and SVG up to 256 KB are accepted, the bytes must match the type, and an SVG cannot contain scripts.
  The verdict's `iconUrl` (null while there is none) is the public `GET /verdicts/:id/icon?v=...` route, served with
  `nosniff` and a sandboxing content security policy, and cached for a year because the address changes with the icon.
  Uploads and removals are audited (`verdict.icon_changed`, `verdict.icon_removed`).
- **Checklists.** `criteria(kind: INTAKE | REVIEW | FINAL)` returns one checklist; each has five delivered items. Same
  operations as verdicts, with the order kept per checklist. Text is up to 300 characters.
  Intake items also have `required` (default true) and `flag` (`SENSITIVE` or `MANIPULATION`, only on an optional item).
  Review and final items are always required. Admitting an intake refuses it while a required intake item is unticked,
  and the story gets `flags`, the flags of the optional items that were ticked. Migration `AddRiskFlags` adds
  `criteria.required`, `criteria.flag` and `stories.flags`, and makes the two seeded risk questions optional.
- **Audit.** `language.*`, `verdict.*` and `criterion.*` events are written in the same transaction as the change. Text
  changes record language, field, old and new text; saving the same values again, or the same order, records nothing.
- **Not yet enforced.** Deleting a verdict or language that stories use will be refused once stories exist.

## Intake

Everything that arrives (the website form, the radio import, the WhatsApp tipline) comes in through the **triage
service**, which writes each submission **straight into this database** as an intake. The back office has no route
that creates intakes: it lists them and decides them. The rules for recording one (the checks, the Intake ID, retries)
are the `IntakeRecorder` in `libs/backoffice-db`, which triage uses with the same entities; this app runs the
migrations. See `apps/triage/README.md` for the triage side.

- **What an intake holds.** The `channel` (lower case, such as `website`, `radio`, `whatsapp`), at least one of a link,
  some text or attachments, and optionally a title, the sender's email, an external reference and when it was received.
- **Retries.** A submission with a `channel` and external reference already recorded gives back the intake made the first
  time, also when copies arrive at the same moment (a unique key decides).
- **Intake ID.** `INTAKE-<year>-<number>`, numbered from 0001 each year, with no upper limit (the 10000th is
  INTAKE-2026-10000), by a counter incremented in the same transaction as the insert, so numbers are never repeated.
- **Reading.** `intakes(filter, page)` (state NEW / ADMITTED / REJECTED, channel, search, received from and until;
  newest first), `intake(id)` (database ID or Intake ID) and `similarIntakes(id)` need `intake.view`. The sender's
  email is returned only to users with `intake.view_contact` (Admin and Supervisor by default).
- **Similar submissions.** `similarIntakes(id)` suggests other intakes that may be the same claim, each with the
  reasons (`LINK`, `FILE`, `TEXT`), links and files first. It suggests only; nothing is joined until the supervisor ticks it.
  - *Link:* compared after removing tracking parameters, `www.`, fragments and trailing slashes; short links are not
    resolved.
  - *File:* the intakes share a file fingerprint (SHA-256 of the content, `attachmentHashes`, in the order of
    `attachmentUrls`; empty where unknown). Triage takes it when it keeps a file. When the back office starts, a
    background job (`IntakeFingerprints`) fingerprints the tipline files of older intakes, once; files on the web (the
    website form's, from before) are left without one. Only the very same file matches: a photo saved again or shrunk by a
    chat app is another file, and pictures are never compared by how they look (every screenshot of a message looks alike).
  - *Text:* the same claim forwarded (lines added around it), mistyped, shortened, reordered or with some words
    changed. Both texts need 8 words or more. `intake_match_text` (made by a migration) lower-cases, drops web
    addresses, punctuation and accents and reads ŵ as w; a word index shortlists 100 intakes, which are then compared by
    letter groups (`pg_trgm`): the texts are alike (0.5), or one is almost whole inside the other (0.8). At most 5 are
    suggested, the most alike first. Tried on English, Chichewa and Tumbuka text it found 98 to 100% of such copies, and
    suggested an unrelated one for about 5% (English) to 17% (Chichewa) of them; about 0.15 s for 100,000 intakes. A claim
    rewritten in other words, or in another language, is not found, and cannot be without AI or translation.
    Needs the `pg_trgm` extension (the migration creates it) and a UTF-8 database.
- **Deciding.** Admitting, rejecting and restoring intakes are one permission, `intake.manage`. `rejectIntake(id, reason)`
  works only on a NEW intake and the reason is optional; `restoreIntake(id)` puts a REJECTED one back among the new ones and
  clears the decision (the audit log keeps what the rejection said). When two people act at once, one wins. Both are
  audited (`intake.rejected`, `intake.restored`). The Rejected Forms page is the list filtered to REJECTED. Admitting
  an intake is done from a story's side (see Stories).
- Receiving an intake writes no audit event: the intake is the record.

## Saved filters

The folders under **Intake** and **Stories** in the navigation: a set of filters of one of those lists, saved once for everyone
to open. They live in `saved_filters` (migration `AddSavedFilters`; `SeedExampleSavedFilters` adds a few examples such as
"In progress" and "WhatsApp tips"). Code is in `src/saved-filters`.

- `savedFilters(scope, languageCode)` is open to anyone signed in: the folders of `INTAKE` or `STORY` (both when no scope is
  given), in list order, with the name in the language asked for and the filters as `{ key, value }` pairs.
- `createSavedFilter`, `updateSavedFilter` and `deleteSavedFilter` need `config.manage`. A verdict or a category that a Stories folder filters by cannot be deleted (the error names the folders): the folders keep its id, and without it they would show nothing. A folder has a colour (hex) and a name,
  which is a translation of entity type `saved_filter` (the English name is required; other languages inherit it when left
  empty), like the other configuration lists.
- The filters are the names the list writes in its address and are checked when saved: Intake has `q`, `channel`, `period`,
  `from`, `to`; Stories adds `status`, `category`, `verdict`, `tag` and `assignee`. At least one has to be set. A time period is either `period`
  (a shortcut: `day`, `week`, `twoWeeks`, `month`, always counted back from the day it is used) or fixed `from` and `to` dates,
  never both. The filters of a folder cannot be changed once saved; the name and colour can.
- Every change is in the audit log (`saved_filter.created`, `.updated`, `.deleted`).

## Categories

Admins with `config.manage` run the topics stories are filed under: `createCategory`,
`updateCategory`, `reorderCategories`, `deleteCategory`. A category has a name (up to 100 characters, English required)
and a description (up to 500) in every system language, with the same inherited-texts behaviour as verdicts. Everyone
signed in can read them with `categories(languageCode)`. Five are delivered (Politics, Economy, Security, Gender and
Society, Environment and Health, each in English, French and Spanish); a country renames, reorders, removes or adds to
them. **A category is optional on a story**, since some countries use none, so deleting every category is fine. A category
that stories are filed under cannot be deleted. How a category maps to WordPress is the publisher's concern and is not
stored here.

## Stories

A story is created by admitting an intake and is linked to that intake and to any others the supervisor attached. It has a
Story ID such as `STORY-2026-001` (numbered each year, at least three digits, no upper limit); queries take the database
ID or the Story ID.

**Statuses** are a fixed list, and the story moves through them in this order:

| Status           | Meaning                                                        |
| ---------------- | -------------------------------------------------------------- |
| Pending          | Admitted, nobody assigned                                      |
| In Progress      | Assigned to a fact-checker (set when someone is assigned)      |
| Ready for Review | The report was submitted and waits for the editor              |
| Final Approval   | The editorial review passed; a supervisor still has to publish |
| Published        | Live on WordPress (set by publishing, which comes later)       |
| Unpublished      | Taken off WordPress by a supervisor                            |

**Archived** is not a status but a flag on the story (`archivedAt`): the status and all progress stay as they were, a
story that is not Published can be archived, and restoring returns it to exactly where it was.

- **Admit** (`admitIntake`, `intake.manage`): a title is required (the intake offers `suggestedTitle`, marked `[TEMP]`),
  and the claim text can be edited. `additionalIntakeIds` lists the other new intakes to admit into the same story; the
  supervisor picks them from the suggestions (`similarIntakes`), and nothing is attached automatically. Intake checklist
  ticks are stored with the item text as it was. The frontend only enables Admit when every item is ticked; the server
  does not insist. Two people admitting at once: one wins, and no Story ID is wasted.
- **Reading** needs `story.view`: `stories(filter, page)` (status, assignee, verdict, category, tag, search; `archived:
true` for Archived Stories), `storyCounts`, `story(id)` (with `lastRemark`) and `storyHistory(id)`.
  Without `story.view_all` a person sees, counts and may edit only the stories assigned to them (others are "not found"); `from`/`to` filter by when the story was created, and a `FINAL_APPROVAL` status filter also lists stories taken off the website.
- **Filters.** `stories(filter)` also takes `channel`, the tipline a story came through (the channel of the intakes it was made
  from: `website`, `radio`, `whatsapp`, ...; not case sensitive).
- **Assign** (`assignStory`, `story.assign`): the user must be active and hold `story.edit` (`assignableUsers` lists them, each with `roleName` in the language of the person asking and `avatarUrl`);
  a Pending story becomes In Progress.
- **Write** (`updateStory`, `story.edit`): title, category, research notes, the report fields (claim, subtitle, rating
  justification, evidence and references) and free-text tags. Send the `version` you loaded as `baseVersion`: if someone
  saved since, the save is refused instead of overwriting them. Evidence is sent as `evidence`, a list of references
  (`id`, `kind` MEDIA/DOCUMENT/SOURCE, `title`, `observed`, `link`, `notes`); the numbered `evidenceAndReferences` text that
  is published is written from it. `observed` is the day it was observed or published, as `YYYY-MM-DD`,
  or empty: a new or changed one must be a real day and not in the future (allowing for the clocks up to 14 hours ahead of
  UTC). A date typed as text before this is kept, and can be saved, as long as it is not changed. The published text shows
  a day as "14 Aug 2019". A reference can keep one file: a photo (JPG/PNG/WebP, up to 10 MB), a video
  (MP4/MOV/WebM, up to 50 MB), a recording (MP3/M4A/OGG/WAV, up to 50 MB) or a PDF (up to 25 MB), sent with
  `PUT /stories/:id/evidence/:refId?name=…` (the raw file as the body, its type as `Content-Type`, signed in); `GET`
  returns it and `DELETE` removes it. Other names for the same type (`audio/x-m4a`, `audio/x-wav`, `audio/mp3`) are kept
  under one (`audio/mp4`, `audio/wav`, `audio/mpeg`). The type is the one the client declares; only a PDF is looked into (it has to start with the `%PDF-` header within its first kilobyte, or it is refused with "The file is not a PDF"). The file is put on the references as they are when it has been uploaded, with a version check and up to three tries, so what someone else saved during a long upload is kept; if the reference was removed meanwhile, the uploaded file is deleted. Taking a reference off removes its file. The picture's alt text is sent to WordPress with the picture.
  **Pictures in the justification:** `POST /stories/:id/text-images` (the raw file as the body, its type as
  `Content-Type`; PNG, JPEG or WebP up to 5 MB, the content is checked) keeps one and answers its address, and
  `GET /stories/:id/text-images/:imageId` returns it to someone who may see the story. The justification holds the address
  in an `<img src alt>`; the picture is named by its content, so the same picture is the same file. Files are not removed
  when a picture is taken out of a text, so that undoing brings it back.
  `archiveStory` takes an optional `reason`, shown in the archive list and cleared on restore.
- **Submit** (`submitStoryForReview`, `story.edit`): In Progress becomes Ready for Review, and is refused until the
  **methodology and research notes** (listed first) and the **title, claim, summary and rating justification** are filled
  in (the message lists what is missing; a text that is only an empty paragraph counts as empty). The research is checked
  only here: approving and publishing look at the report fields alone. The category is optional.
  A **proposed verdict** is also needed (`updateStory` takes `proposedVerdictId`, null takes it off; `Story.proposedVerdictId`
  says what it is). Only the submission asks for it, so a story that was already in review without one can still be
  approved. On submitting, the verdict the editor starts from (`verdictId`) becomes the proposed one, unless an editor has
  already set a verdict on that story in an earlier round (that choice is kept). The editor changes it with
  `setStoryVerdict` as before, and `story.updated`, `story.submitted`, `story.verdict_set` and `story.review_approved`
  record the names of the proposed and the final verdict. The proposal is a foreign key to the verdicts with `ON DELETE
  RESTRICT`, so a verdict a story proposes cannot be deleted (migration `AddProposedVerdict`).
- **Withdraw** (`withdrawStoryFromReview(id)`, `story.edit`, and the story must be one the person can reach): Ready for
  Review goes back to In Progress, with the same assignee and no remark, so the report can be edited and submitted again.
  It is allowed until the **review has started**: the editor has ticked (or unticked) a criterion or set the verdict since
  the latest submission; `Story.reviewStarted` says so (false in lists). After that only the editor can send the story
  back, and the call is refused. It is recorded as `story.withdrawn` and the history shows it as kind `withdrawn`, with who
  and when. When the editor and the fact-checker act at the same moment only one succeeds: every change to the story raises
  its version, withdrawing happens only if the version is still the one read before the log was checked, and the verdict,
  the review ticks and a reassignment only happen while the story is still in the status they were read in (the final
  ticks, in Final Approval). Anyone with `story.edit` who can reach the story may withdraw it, including an editor or
  supervisor for someone else's report; the assignee is not notified.
- **Review**: `setStoryReviewChecks` and `setStoryVerdict` (`story.review`, `story.set_verdict`) work while the story is
  Ready for Review. **Approve** (`approveStoryReview`, `story.review`) moves it to Final Approval, and the server refuses
  unless **every review checklist item is ticked**, the required fields are still filled in and **a verdict is set**.
  `publishStory` is refused without a verdict too, also when a published story is sent again.
- **Sensitive stories**: the flag `sensitive` (see `Story.flags`) is for people who hold `story.handle_sensitive`, a
  permission of its own that is checked together with the step's own (`story.edit` to write, `story.review` to review,
  `story.publish` to publish). Without it, every step after the intake is refused for a flagged story: working on it
  (`updateStory`, pictures, references, `submitStoryForReview`, `withdrawStoryFromReview`), reviewing it
  (`setStoryVerdict`, `setStoryReviewChecks`, `approveStoryReview`), and the last steps (`setStoryFinalChecks`,
  `moveStoryBack` from any status, `publishStory`, `unpublishStory`, `retryStoryPublication`, `resendSubmitterEmails`,
  `archiveStory`, `restoreStory`); reading it, and the intake, are not. `assignStory` refuses an assignee without it (the person assigning does not need it, so
  a plain Supervisor can still route a sensitive story to a senior), `assignableUsers(sensitive: true)` lists only those
  who hold it, and the people told when a sensitive story is admitted, flagged or submitted (`story_sensitive`,
  `story_ready_for_review`) are the ones who hold both `story.review` and it, or `story.publish` and it when the story is
  already in final approval. `setStorySensitive`
  (needs `story.assign` and `story.handle_sensitive`) puts the flag on or takes it off and records `story.flags_changed`.
  `stories(filter: {flag})` and a saved filter's `flag` filter by it. The Admin has the permission, and the default roles
  Senior Fact-Checker, Senior Editor and Senior Supervisor (the Fact-Checker's, the Editor's and the Supervisor's
  permissions with it). The migration gives it to the roles that manage roles and, on an installation that already has
  roles, adds the three senior roles; the existing Fact-Checker, Editor and Supervisor do not get it. Senior Editor is
  the reviewer for sensitive stories.
- **Final quality check**: `setStoryFinalChecks` (`story.publish`) ticks the `FINAL` checklist while the story is in Final
  Approval, and `finalChecklist` on the story says what is ticked. `publishStory` is refused until every item is ticked (an
  empty list asks for nothing). The ticks are kept in the same table as the review ticks, told apart by `kind`.
- **Who can change what**: a story is written (`updateStory`, pictures, evidence files) only while it is Pending or In
  Progress. With the editor, in Final Approval, Published or Unpublished it is read only until it is moved back, and a
  Published story has to be unpublished first.
- **Shifting left** (`moveStoryBack(id, toStatus, remark)`): always needs a **remark**. The moves allowed are In Progress
  → Pending (takes the assignee off), Ready for Review → In Progress, Final Approval → Ready for Review or In Progress, and
  Unpublished → Pending, In Progress, Ready for Review or Final Approval. A Published story has to be unpublished first.
  Who may do it depends on the status the story leaves: `story.assign` from In Progress, `story.review` from Ready for
  Review, `story.publish` from Final Approval and from Unpublished. The verdict and the ticks stay.
- **Remarks and the life cycle.** There is no separate history table: every move, with its remark (the audit `reason`),
  who made it and when, plus admitting, reassigning, archiving and restoring, is recorded in the audit log in the same
  transaction as the change, and a story's timeline is read from those events. The story shows only the remark of the move
  into its current status (`lastRemark`; a later move without a remark clears it), and `storyHistory` returns the whole life
  oldest first. Both are readable by anyone who can see the story (`story.view`) and show only the step, remark, name and
  time, not the audit log's IP addresses or emails, so `audit.view` is not needed.
- **Archive** (`archiveStory`, `story.archive`): not for a Published story. An archived story cannot be assigned, edited or
  moved. `restoreStory` brings it back.
- **Publish and unpublish** (Final Approval → Published → Unpublished) are requested through the API and carried out by
  the publishing worker; see Publishing.
- A verdict used by a story cannot be deleted, nor can a category.

Not built yet: notifications when a story is assigned. A user with `story.edit` can edit any
story that is not archived, published or unpublished, not only their own.

## Publishing

Publishing is split in two so that nothing but the bridge knows what the public site is.

- **`publishing/`** works with **publishing fields** only: the story's ID, title, subtitle, claim, rating justification,
  evidence and references (Markdown), tags, and the names of its verdict and category in the publishing language. It
  hands them to a `ContentPublisher` (an interface) together with the bridge's **reference** from last time, and keeps
  the reference it gets back without looking inside it. It does not know what a post, a term or a REST route is.
- **`wordpress/`** is the bridge, the one implementation of `ContentPublisher`. It owns the mapping and the
  conversation: it signs in with an application password, finds or creates the verdict's category and the tags, turns the
  Markdown into HTML (raw HTML is escaped, never published), builds the post the theme expects (the fact-check in custom
  fields, the verdict as the post's category, the topic as a field, the story ID in the `story_id` field), creates or updates it, and
  decides whether a failure is worth retrying. Another site type would be another bridge bound in
  `wordpress.providers.ts`.

**How it works**

- `publishStory(id)` (`story.publish`) only queues the publication and answers at once; a worker (every
  `PUBLISHING_POLL_SECONDS`) sends it. A story in **Final Approval** is published, and a **Published** story that was
  edited is sent again to update the same item on the site. When the site has it, the story becomes Published.
- **Progress** is the story's `publication`: action, state (`QUEUED`, `WORKING`, `DONE`, `FAILED`), the address on the
  site, attempts, the last error, when the next try is, who asked, and `upToDate` (whether the site shows the story as
  it reads now). `publishingStatus` says whether this deployment has a site at all.
- **Retries.** A site that cannot be reached, is busy (429) or fails (5xx) is tried again after 30 seconds, 2, 10 and 30
  minutes, then hourly, up to `PUBLISHING_MAX_ATTEMPTS`. A refusal (401, 400, ...) gives up at once. Giving up leaves the
  story where it was, writes `story.publication_failed` to the audit log, and `retryStoryPublication` tries again once it
  is fixed.
- **No duplicates.** The story ID (`STORY-2026-001`) is the identity of the post on the site. The bridge writes it to
  the post's `story_id` field on every publish and keeps the post ID. With no post ID it looks the post up like this:
  first by `story_id`; then, only for a story imported from Meedan Check (it has a `checkId`), by the `check_id` field
  that Meedan-era publishing filled. A post found either way is updated, never duplicated, and gets its `story_id`, so
  the next lookup hits it at once. `check_id` is searched, and written (with the same Meedan number) only for a story that has one; a story made here never gets it. A retry after a lost answer finds
  the post that was made the same way. **The WordPress site needs a `story_id` text field** (writable through the REST
  `fields` and searchable as post meta, like `check_id`). A job a crashed worker left "working"
  is picked up again after 10 minutes without a sign of life, and two instances never take the same job. The bridge says
  it is alive before and after each file it sends (`startedAt` is moved forward each time), so a publication with several
  slow uploads is not taken for a stuck one. A publication needs a verdict when it is sent, not only when it is asked
  for: a request queued before the verdict was required, or put back by `retryPublication`, fails at once with a message
  saying so.
- **Unpublishing** (`unpublishStory(id, remark)`, `story.unpublish`, remark required) moves the post to WordPress's trash;
  it is not deleted. The story becomes Unpublished. To publish it again, move it back to Final Approval (that needs a
  remark) and publish: the same post is restored from the trash and all its fields are updated. If someone deleted the
  post in WordPress meanwhile, a new one is made.
- A Published story can be edited, an Unpublished one has to be moved back first.

**Settings** (all three WordPress ones, or none; without them publishing is switched off and publishing requests are
refused): `WORDPRESS_URL`, `WORDPRESS_USERNAME` and `WORDPRESS_APP_PASSWORD`, an application password of a dedicated
service user, never a personal account. Also `PUBLISHING_LANGUAGE`, `PUBLISHING_POLL_SECONDS`,
`PUBLISHING_MAX_ATTEMPTS` and `WORDPRESS_TIMEOUT_SECONDS`; see `.env.example`.

- **The picture.** Every post is sent with a featured image: the story's own picture, or the default thumbnail when it has
  none (read from S3; with no bucket the post has no picture). The bridge uploads it to the site's media library (the standard `/media` endpoint, as the old publisher did) before
  it writes the post, and remembers the media item and which picture it was, so sending a story again does not upload the
  same picture twice. A changed picture is a new upload.
- **The pictures of the justification.** Each picture of this story that the justification shows is uploaded to the media
  library and the post has the site's address for it, with its alt text. A picture already sent is not sent again. Every
  other picture (from another website or another story) is left out.
- **The files of the references.** A file kept with a reference (photo, video, recording or PDF) is uploaded to the same
  media library and shown under the evidence text of the post, after it: an image as a picture, a video or a recording with a
  player, a PDF as an "Open the PDF" link, each with the number of its reference, its title and its source link (`figure` elements in the `evidence_and_references`
  field; the text itself is still cleaned of pictures). The files are named `<story ID>-evidence-<n>.<ext>` on the site, never
  with the name they were uploaded with, which can hold private details. Each file is remembered with its hash (kept with
  the file when it is attached), so sending a story again uploads only a new or replaced file, and a file is read from S3 only
  when it has to be sent. When the site refuses a file the publication fails with a message that names the reference
  ("WordPress refused the file of reference [2] (Title) (413): ..."). An upload is given at least 5 minutes. A file taken off
  a reference disappears from the page at the next publication; its media item stays in the site's library. What was
  uploaded is remembered at once, also when the publication then fails: a failure hands back the reference as far as it got
  (`PublishingError.reference`: the post it knows, the picture, the files and the pictures of the justification already
  sent), the service keeps it, and the next attempt or retry sends only what is missing, so no media items are left
  orphaned in the library. A reused file is trusted:
  if someone deletes its media item on the site, the page shows a broken file until the file is replaced. The site's
  limits are in `deploy/wordpress/php.ini` and `deploy/nginx/wordpress.conf.template` (64 MB per file). In the back-office
  previews a photo and a PDF's link are ready at once and a video or a recording is fetched only when it is played, so a
  report with several large files of those kinds does not download them all.

**Not covered yet:** the live preview. The theme's `toxic` flag is never set, because the back office does not track it.

**What WordPress needs.** Only the `story_id` text field on posts. Everything else is the site as it is: the standard
posts, terms and media endpoints, and the newsletter plugin's subscriber list the digest reads.

**Trying it locally:** `npm run db:up` also starts an S3-compatible server (Adobe S3Mock, port 9090) with a bucket called
`media`. Start the back office with
`S3_BUCKET=media S3_ENDPOINT=http://localhost:9090 S3_FORCE_PATH_STYLE=true AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x`.
(MinIO would do too, but its images are no longer published.) For something lighter,
`node apps/backoffice/tools/mock-s3.mjs` is a stand-in on port 4030 that keeps the files in memory and can be told to
fail (see its header).

**Trying it without WordPress:** `node apps/backoffice/tools/mock-wordpress.mjs` starts a stand-in for the REST API on
port 4010 (it can also fail or drop a connection on request, see the file's header). Start the back office with
`WORDPRESS_URL=http://localhost:4010 WORDPRESS_USERNAME=publisher WORDPRESS_APP_PASSWORD=secret PUBLISHING_POLL_SECONDS=1`.
The Postman folder "11 Publishing" runs against it and skips itself when no site is set up.

## Pictures

A story has a picture, and the system has a default thumbnail for a story without one. The files are kept in **S3**
(the verdict icons stay in the database), and the database only knows what they are (type, size, when they were set).
They travel over plain HTTP rather than GraphQL, and the bucket stays private: the back office reads the files and sends
them on.

- **Names.** A story's picture is the file `stories/<story ID in lower case>` (for example `stories/story-2026-001`), so
  a new picture replaces the old one and taking it off deletes the file. The default thumbnail is always the file
  `defaults/story-thumbnail`, so its address never changes however often it is replaced. The type is kept with the file.
  With `S3_KEY_PREFIX` (for example `cv/`) every name starts with it, so deployments can share a bucket.
- **Settings:** `S3_BUCKET` (required to keep pictures), `S3_REGION`, `S3_KEY_PREFIX`, and for an S3-compatible server such
  as MinIO `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE=true`. Credentials come from the usual AWS places (in AWS, the task
  role). The app needs `s3:PutObject`, `s3:GetObject` (the existence check uses it too) and `s3:DeleteObject` on the files, and `s3:ListBucket` on the bucket so that a missing file reads as "not found" instead of "access denied".
- **The delivered default** (a flat grey 16:9 image) is put in the bucket when the app starts and the file is missing, and
  again if it ever goes missing.
- **Without a bucket** no picture can be set (`503`) and `storySettings.storageConfigured` says so; stories are published
  without a featured image rather than not at all.
- **If S3 fails** while publishing, the publication waits and tries again, with the reason, like a site that is down; if
  S3 refuses (permissions, no such bucket) it gives up at once.

- `PUT /stories/:id/image` (`story.edit`) with the image as the body and its type as `Content-Type`; `DELETE` takes it
  off. `GET /stories/:id/image` (`story.view`) serves it. The story's `imageUrl` is that address (null while it has no
  picture of its own). A picture can be set while the story can be edited, including after it is Published.
- A picture must be a PNG, JPEG or WebP image of at most 5 MB and 6000 pixels a side, and it must have the **configured
  shape** (16:9 unless changed). The back office screen cuts a picture of any shape to it, from its middle, before it
  is sent (a picture chosen by hand, a photo of the claim or a frame of a claim video; the cut keeps to the 5 MB). The
  server does not crop: it refuses a picture that was not cut to the shape, saying what shape it has, so an API
  client has to crop first.
- `storySettings { aspectWidth aspectHeight thumbnailUrl }` (anyone signed in) and `setStoryAspectRatio` (`config.manage`)
  read and change the shape. Pictures already on stories are not touched when it changes.
- `PUT /settings/stories/thumbnail` (`config.manage`, at most 2 MB, same shape rule) replaces the default thumbnail. It
  can be replaced but never removed: a flat grey one is delivered with the installation, so the setting is never empty.
- Changing a picture makes the story's publication out of date (`upToDate` is false) until it is sent again.

## Email

Email is sent over SMTP and is switched off without `MAIL_HOST`, which then needs `MAIL_FROM` (and `MAIL_USER` with
`MAIL_PASSWORD` if the server wants a login). The wording is in English, French and Spanish, following
`PUBLISHING_LANGUAGE`.

- **The person who sent a claim in** is told when the story has been published: the title and the address of the post.
  This happens once per sender (the intake records that it was done), however often the story is sent again or
  unpublished and published, and a sender who sent the claim in several times gets one email. If the mail server
  refuses, the story is published all the same. Someone with `story.publish` can press **Send again** on the published
  story (`resendSubmitterEmails`): it emails, with the address of the published page, the senders not told yet (those whose
  email failed, everyone if email was not set up at the time, and any intake attached since) and records the outcome like
  the publication does; those told before are not emailed twice, so pressing it again sends nothing. A sender is marked as told
  in one statement before the email goes (and the mark is taken off if the email is refused), so two people pressing it at the
  same moment, or two instances, cannot both send. It is refused for a
  story that is not published. Sending the changes of a story that is already published does not email anyone by itself.
- **What came of it** is kept in the audit log, never with an address: `story.submitters_notified` with how many were
  told in that run (`count`) and in all (`total`), and how many could not be reached (`failed`), or `story.submitters_not_notified` with a `reason`
  (`not_configured`, `no_address`, `no_link` when the site gave no address for the post, or `failed`). What the mail
  server said is not kept, as it can quote the address: only its response code (`code`). `Story.submitterNotice` gives the latest one (`SENT`, `FAILED`,
  `NO_EMAIL_ADDRESS` or `NOT_CONFIGURED`, with the counts and the time) and the published story shows it. It is null
  when nothing was recorded, as for a story published before this was kept. It arrives a moment after the publication is
  done.
- **The daily digest** lists what the site published in the last 24 hours (title, picture, date) and goes to the
  subscribers of the site's newsletter plugin, in batches of 50 with the addresses hidden from each other. Both the list
  and the posts come from the WordPress site, as before, so it needs the WordPress settings and `SUBSCRIBE_API_KEY` (the key
  the plugin wants); without them it is switched off. It is sent at `DIGEST_TIME` (HH:MM, default 00:00) in
  `DIGEST_TIMEZONE` (default `CRON_TIMEZONE`, then UTC). Each day is claimed in the `digest_runs` table before anything
  is sent, so several instances or a restart never send it twice, and one that was missed by more than two hours is
  skipped. A day with nothing to report sends nothing.

**Trying it without a mail server:** `node apps/backoffice/tools/mock-smtp.mjs` starts a stand-in on port 4025 that keeps
every message (read them at `http://localhost:4026/messages`). Start the back office with
`MAIL_HOST=localhost MAIL_PORT=4025 MAIL_FROM="iVerify <no-reply@example.org>"`. The mock WordPress also serves the
subscriber list (`SUBSCRIBE_API_KEY=testkey`) and the posts the digest reads.

## Tipline (WhatsApp)

The tipline is the WhatsApp number people write to with a claim. The **bot runs in the triage service**: Meta's webhook,
the WhatsApp settings (token, number, secrets) and the replies are all there (see `apps/triage/README.md`). Every claim
becomes an intake with the channel `whatsapp`, so it is admitted or rejected like any other.

What the back office keeps is what admins set, which triage reads from this database:

- **A switch per channel** (`tiplineSettings`, `setTiplineChannelEnabled(channel, enabled)`). While WhatsApp is switched
  off, the bot only sends the "inactive" message and takes no claims. Messenger has a switch too but no bot yet, so it
  stays off. Each change is audited (`tipline.channel_enabled`, `tipline.channel_disabled`).
- **The menu** (`tiplineMenu`, `createTiplineMenuItem`, `updateTiplineMenuItem`, `deleteTiplineMenuItem`,
  `reorderTiplineMenu`; at most 10 options, labels of at most 24 characters, as WhatsApp lists allow) and **the bot's
  messages** (`tiplineMessages`, `updateTiplineMessage`). Menu labels and messages are translations like the verdict
  names: written in English, optionally in the other languages, falling back to their base language. A fresh install
  starts with a welcome text, a menu of "Submit a claim" and "About this tipline", and the usual messages in English.
- **The status** (`tiplineWhatsapp`): whether the number answers, as triage last found it (it checks every five
  minutes and records it in `tipline_settings`), with `checkedAt`; never checked when triage has not looked yet.
  `webhookPath` is the path to give Meta after the public address of triage.

All of it needs `config.manage` (Configurations > Tipline).

**Files people sent.** Triage keeps them in this deployment's bucket under `tipline/<message id>` (with the same
`S3_KEY_PREFIX`), privately; an intake refers to them as `/tipline/media/<message id>`, which `GET /tipline/media/:id`
serves here to users with `intake.view`, and to users with `story.view` when the file came with the claim of a story they
may see (their own, without `story.view_all`). **Triage and the back office must use the same bucket and key prefix.**

## Notifications (in the back office)

The bell in the top bar. People are told, in the back office, what happens to the stories they work on and what waits for
them. The story workflow makes them and never depends on them: one that cannot be saved is only logged.

| Kind                                   | Who is told                                                                 | When                                                |
| -------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| `story_assigned`                       | the person the story is given to                                            | `assignStory` (not when they gave it to themselves) |
| `story_ready_for_review`               | active people whose role holds `story.review`, except the one who submitted | `submitStoryForReview`                              |
| `story_final_approval`                 | active people whose role holds `story.publish`, except the one who approved | `approveStoryReview`                                |
| `story_returned`                       | the assignee, with the remark and the status it went back to                | `moveStoryBack` (not when they did it themselves)   |
| `story_withdrawn`                      | active people whose role holds `story.review`, except the one who withdrew  | `withdrawStoryFromReview`                           |
| `story_published`, `story_unpublished` | the assignee (with the remark for unpublishing)                             | the publishing worker                               |

`myNotifications(limit)` gives the signed-in person's newest first (30 by default, 100 at most) with `unreadCount`;
`markNotificationRead(id)` and `markAllNotificationsRead` change only their own. A notification keeps what happened and its
facts (`kind`, story number and title, who, remark), and the screen words it in the person's language. Those older than
90 days are removed when new ones are made for the same people. There is no push: the web app looks every minute.

## Importing stories from Meedan Check

A one-off move of the stories of a Meedan workspace, driven by a script (the Postman collection
`meedan-migration`) and not by a screen. The back office end is one mutation, `importStories`, which needs the
`story.import` permission (the Admin role has it on a fresh install; an existing database has to be given it).

- Up to 100 stories per call, each with its own result: `CREATED`, `WOULD_CREATE` (a dry run), `DUPLICATE` or
  `FAILED` with the reason, and `warnings` for what was left out.
- **No duplicates.** A story is identified by the check ID Meedan gave it. Each call looks them all up first, a unique
  index guards the insert, and a check ID repeated in a call counts once, so running the same import again, or two at
  once, adds nothing (the story that is already there is named in the result).
- A story comes in at the status it is sent with, with its original creation date, and its Story ID is numbered within
  the year it was created, oldest first. A verdict or category is found by its name in English or in the
  `PUBLISHING_LANGUAGE`, so for a Spanish workspace run the back office with `PUBLISHING_LANGUAGE=es`; a name that
  matches nothing is a warning and the story comes in without it. The audit log records `story.imported` with the status
  Meedan had.
- `dryRun` checks everything and writes nothing.
- **Pictures.** With `importImages`, the back office fetches the picture each story is sent with (`imageUrl`) and keeps
  it as the story's picture in S3, as for a picture set by hand, except that it need not have the cropped shape. A
  picture that cannot be had (not found, not a PNG, JPEG or WebP picture, over 5 MB, no storage) is a warning and the
  story is imported all the same. In a dry run the pictures are fetched and checked but not kept. The address is
  not ours, so it is fetched with care: http and https only, addresses inside this network refused (set
  `IMPORT_IMAGE_ALLOW_PRIVATE=true` only to try it against a stand-in on this machine; this includes an IPv4 address
  written inside an IPv6 one, such as `::ffff:7f00:1`, `64:ff9b::a9fe:a9fe` or `2002:7f00:1::`), at most three redirects, 20
  seconds, and the bytes must really be a picture. The name is looked up once to be checked and again when the connection is
  made, so a name that answers differently the second time (a "DNS rebinding" trick) is not caught.
- A page of stories is a big request: `REQUEST_BODY_LIMIT_KB` (2048 by default) is the largest JSON request the API
  takes.

### The migration wizard (Configurations, Migration)

A guided screen for the same move: connect to a Meedan workspace, check what is missing here (this **writes nothing**),
fix it, then import. It needs the `story.import` permission, and the tab lives in Configurations, so the person also
needs the permission to open that page (`config.manage`); adding a verdict or category needs it as well.

- **The screen.** The Migration tab is hidden. A person who holds `story.import` shows it by tapping the version line at
  the foot of their profile page seven times (from the fourth tap a message counts the taps left), like the developer
  options of a phone. It stays shown for that person in that browser for 24 hours (a cookie, `SameSite=Strict`), and has
  "Hide this tab again". It only keeps the tab out of sight: the API checks the permission on every call.
- **What the person types:** the workspace name, the API key, the dates, the language of the workspace's task and status
  names (`meedanLanguage` of the Postman collection) and where an item with a verdict that was never published goes in. The
  address of Meedan is a setting of the installation, `MEEDAN_URL` (the public Check API by default; it must be https unless it is a stand-in on this machine, and redirects are not followed, so the key is never sent to another address), never typed by a person. A key can only have visible characters, and the language of the names can be any code whose language has names (`es-co` uses `es`).
- **The API.** `probeMeedan` (is the key right, how many items match), `startMigrationCheck`, `migrationCheck(id)` (read
  every second while it runs), `cancelMigrationCheck` and `migrationSetup`. The key comes in the input of a mutation, so it
  is never in an address; it is used for the call and held by the running check only, and is not stored, logged, put in
  the audit log or returned. A check is kept in memory for three hours, can be read only by the person who started it, and
  one check of a person runs at a time (a person's earlier finished check is dropped when they start another, and a full store drops its oldest finished check). A check is held by the process that runs it: after a restart, or behind a second instance, the page reports that there is no such check, and the check is started again. A check ends by itself when Meedan keeps sending the same page, sends many more pages than its own count says, or after 45 minutes. Meedan's problems come back as `MEEDAN_KEY`, `MEEDAN_WORKSPACE`,
  `MEEDAN_UNREACHABLE`, `MEEDAN_BUSY` or `MEEDAN_INVALID`. The audit log records `migration.checked` (who, which workspace,
  the counts).
- **The report.** What would be added, what is already here, what cannot be imported (with the reason), the verdicts and
  categories Meedan uses with whether each exists here, and a list of findings marked *must fix* (nothing to import,
  items that cannot be imported, a verdict a published story needs that is not here), *should fix* (a category or a verdict
  that is missing, pictures with nowhere to keep them, the site language not matching the Meedan names) or *for
  information*. Pictures are not fetched by the check.
- **Fixing what is missing.** For each verdict or category Meedan has and this installation does not, the person adds it as
  new (a confirmation names it first; the English name is the Meedan name, a verdict starts grey with the description
  "Added from Meedan Check", and the language of the site gets the same name when it is one of ours), or says that the Meedan
  name stands for one that exists (an alias: `verdictAliases` and `categoryAliases` of the input, kept in the screen and sent
  with the check and the import). "Add all missing as new" lists the names and asks once. Nothing is added unasked.
- **The import** (`startMigrationImport`, `migrationImport(id)`, `cancelMigrationImport`). It starts only from a finished
  check of the same person, made with the same settings (workspace, dates, language, where unpublished stories with a
  verdict go in, and the aliases), that has no `nothing_to_import` and no `verdict_missing` finding; stories that cannot be
  imported are left out after the person confirms (`acknowledgeSkipped`). The key is sent again and held by the running job
  only. It reads a page at a time, oldest first, and gives each page to `importStories` (check ID verification, Story IDs
  numbered by year, one `story.imported` audit entry per story), with the pictures when `importImages` is true. Counts
  (added, already here, failed), the stories that failed and the warnings by kind are in the job. One import runs at a time;
  it can be stopped between pages and started again, as nothing is added twice. The audit log records `migration.imported`
  (who, workspace, counts and the settings used), never the key. Just before a page is saved, the story import looks again at
  the verdicts and categories here, so a story whose verdict was removed after the check is counted as failed, not saved.
  The import has its own limit of three hours (the check has 45 minutes); another person cannot stop someone else's running
  import, so it blocks a new one until it ends or its time is up. Story IDs are numbered in the order of saving: a later run
  over older dates gets later numbers, and stories that come in live meanwhile are numbered in between.
- **The mapping** is the one of the Postman collection, ported to `src/meedan-migration/meedan-mapper.ts` with the label
  tables of the old services in `meedan-labels.ts`, so the check and the import see an item the same way.

## Errors

GraphQL errors carry a code in `extensions.code`: `BAD_REQUEST`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`
(for example an intake already decided, a story changed by someone else, or a move that is not allowed),
`PAYLOAD_TOO_LARGE`, `TOO_MANY_REQUESTS` and `PASSWORD_CHANGE_REQUIRED`. A malformed ID is `NOT_FOUND`, not a server error.

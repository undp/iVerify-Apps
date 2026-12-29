# iVerify

iVerify helps a country's fact-checking team find false and harmful information, check it, and publish the result
for the public. It is supported by the [United Nations Development Programme (UNDP)](https://www.undp.org).

This repository holds the **iVerify Backoffice (V3)**: the apps fact-checkers use every day, and the service that
collects stories from the public.

> **Versions:** this is **V3**. See [VERSIONS.md](VERSIONS.md) for what V1, V2 and V3 are and what changed in each.
> Countries still on V2 (Meedan Check) should use the
> [`v2.0.0`](https://github.com/undp/iVerify-Apps/releases/tag/v2.0.0) release.

## Index

- [How iVerify works](#how-iverify-works)
- [Architecture](#architecture)
- [What is in this repository](#what-is-in-this-repository)
- [Main features](#main-features)
- [Run it on your computer](#run-it-on-your-computer)
- [Settings](#settings)
- [Deployment](#deployment)
- [Moving a country from V2 to V3](#moving-a-country-from-v2-to-v3)
- [Tests and checks](#tests-and-checks)
- [More documentation](#more-documentation)
- [Governance and support](#governance-and-support)

## How iVerify works

1. **A story comes in.** Someone from the public sends a claim they want checked, through the **website form**,
   **WhatsApp** or **Facebook Messenger**. Radio messages can also be brought in automatically.
2. **The team looks at it.** The story shows up on the **Intake** page of the Backoffice. A team member admits it
   (or rejects it). If the same claim was sent before, the Backoffice suggests the match.
3. **A fact-checker checks it.** The story goes through clear steps: research, writing, review. The fact-checker
   adds evidence and proposes a verdict (for example *False* or *Half True*).
4. **An editor approves it.** The editor reviews the report and the verdict.
5. **It is published.** With one click the report becomes an article on the country's **WordPress** website. It can
   later be updated or taken down.
6. **People are told.** The person who sent the claim gets an email, and subscribers get a daily digest.

## Architecture

```mermaid
flowchart LR
    public([Public])
    staff([Fact-checkers and editors])

    subgraph Inputs
        form[Website form]
        wa[WhatsApp]
        fb[Messenger]
        radio[Radio feed]
    end

    subgraph iVerify["iVerify (this repository)"]
        triage[Triage<br/>NestJS · port 3335]
        api[Backoffice API<br/>NestJS + GraphQL · port 3336]
        web[Backoffice web app<br/>React]
        db[(PostgreSQL)]
    end

    s3[(Amazon S3<br/>files and images)]
    wp[WordPress website]
    mail[Email<br/>SMTP]

    public --> form & wa & fb
    form & wa & fb & radio --> triage
    triage -- writes intakes --> db
    triage -- files --> s3
    staff --> web --> api
    api --> db
    api --> s3
    api -- publish / update / unpublish --> wp
    api -- emails and digest --> mail
```

In plain words:

- **Triage** is the front door. Every story from the public comes in here and is saved straight into the
  Backoffice database. Triage can only add new stories and run the tiplines; it cannot see users or published
  reports.
- The **Backoffice API** is the brain. It holds all stories, users, roles and settings, and it publishes to WordPress.
- The **Backoffice web app** is what staff open in their browser. It talks only to the Backoffice API.
- **PostgreSQL** stores everything. **Amazon S3** stores files: pictures, evidence and files people send in.
- In production a web server (nginx or a load balancer) sits in front and sends each address to the right app.

The public WordPress website and its theme are not in this repository. `docker-compose.wordpress.yml` can run a
WordPress server next to the Backoffice, but the site itself is set up separately.

## What is in this repository

This is an [Nx](https://nx.dev) monorepo (several apps and shared code in one repository).

| Folder | What it is |
|---|---|
| `apps/backoffice` | Backoffice API. NestJS, GraphQL, TypeORM, PostgreSQL. [README](apps/backoffice/README.md) |
| `apps/backoffice-web` | Backoffice web app. React, Vite, Tailwind CSS. [README](apps/backoffice-web/README.md) |
| `apps/triage` | Takes in stories from the website, WhatsApp, Messenger and radio. NestJS. [README](apps/triage/README.md) |
| `libs/backoffice-db` | The database tables and migrations, shared by the Backoffice API and Triage |
| `libs/auth` | Shared sign-in code (tokens and API keys) |
| `libs/s3` | Shared code for saving files to S3 |
| `libs/theme` | Colours and fonts shared by the web app and the emails |
| `libs/unitedwave-client` | Reads messages from the United Wave radio feed |
| `deploy/` | Everything needed to deploy: nginx, ECS task definitions, settings examples. [README](deploy/README.md) |
| `docs/` | Diagrams of the V2 flows (submitting a story, triage, fact-checking result, publication, stats), kept for reference |

## Main features

**For the team**
- Personal accounts, invitation links by email, and **roles and permissions** (Admin, Editor, Senior Editor,
  Supervisor, Senior Supervisor, Fact-Checker). Admins can change what each role may do.
- **Intake** page: all new stories in one list, with suggestions for repeated claims (by link, file or similar text).
- **Story steps**: research, writing, review and publishing, with checklists at each step.
- **Rich text editor**, references, and evidence as photos, videos, audio or PDFs.
- Image search of a claim's pictures with **Google Lens** or **TinEye**.
- **Verdicts** with their own icons and colours, set by the admin.
- **Preview** of the article as it will look on the website, a **share card** to download, and ready-made posts for
  social media.
- **Sensitive stories**: only people with the right permission can see them.
- Filters, saved filters, tags and categories.
- Simple counts on the dashboard.
- Works in **several languages**, and on phones as well as computers.

**Publishing and messages**
- Publish, update and unpublish on **WordPress** in one click. Failed publications are retried.
- Email to the person who sent the claim when it is published.
- Daily email digest for subscribers.

**Security**
- Short-lived sign-in tokens, rate limits on logins, and an audit log of changes and a security log of sign-ins.
- Triage connects to the database with its own limited account.

## Run it on your computer

You need **Node.js 24** (see `.nvmrc`) and **Docker** (for the database).

```bash
npm ci

# 1. Settings for the Backoffice API, then edit the secrets in it
cp apps/backoffice/.env.example .env.backoffice

# 2. Start PostgreSQL in Docker (port 5434)
npm run db:up

# 3. Start the apps, each in its own terminal
npm run backoffice        # API on http://localhost:3336/graphql
npm run backoffice-web    # web app on http://localhost:5173
npm run triage            # Triage on http://localhost:3335/triage (optional)
```

On first start the API sets up the database and creates the first Admin from `BOOTSTRAP_ADMIN_EMAIL` and
`BOOTSTRAP_ADMIN_PASSWORD`. Sign in with those at http://localhost:5173. You will be asked to choose a new password.

Stop the database with `npm run db:down`.

## Settings

All settings come from **environment variables**. Nothing is hard-coded per country.

| Where | Full list |
|---|---|
| Backoffice API | [`apps/backoffice/.env.example`](apps/backoffice/.env.example) |
| Triage | [`apps/triage/README.md`](apps/triage/README.md) |
| Whole stack with Docker Compose | [`deploy/compose.env.example`](deploy/compose.env.example) |

The most important ones:

| Setting | What it is for |
|---|---|
| `DATABASE_*` | The PostgreSQL database |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Signing people's sign-in tokens. Use long random values |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | The first Admin, created on an empty database |
| `TRIAGE_DATABASE_PASSWORD` | Password for Triage's limited database account |
| `TRIAGE_API_KEY` | Key the website form uses to send stories to Triage |
| `WORDPRESS_URL`, `WORDPRESS_USERNAME`, `WORDPRESS_APP_PASSWORD` | Where to publish articles |
| `MAIL_*` | The SMTP server for emails |
| `S3_BUCKET`, `S3_REGION`, `S3_KEY_PREFIX` | Where files are kept. Triage and the API must use the same bucket and prefix |
| `WHATSAPP_*`, `MESSENGER_*` | The WhatsApp and Messenger tiplines (optional) |

Never commit real settings files. `.env` files are ignored by git.

## Deployment

Three Docker images make up V3. They are the same for every country; only the settings change.

| Image | Built from |
|---|---|
| `iverify-backoffice-api` | `apps/backoffice` |
| `iverify-backoffice-web` | `apps/backoffice-web` |
| `iverify-backoffice-triage` | `apps/triage` |

There are two ways to run them:

- **One server with Docker Compose** (test servers, or a small country): `docker-compose.yml` runs the three apps,
  PostgreSQL and nginx. Add `docker-compose.https.yml` for HTTPS with Let's Encrypt, and
  `docker-compose.wordpress.yml` to run the WordPress site on the same server.
- **AWS ECS (Fargate)** for production, with a managed PostgreSQL such as RDS. Task definitions are in `deploy/ecs/`.

The database must be reachable only by the Backoffice API and Triage, never from the internet. Only the addresses
listed in `deploy/nginx/edge.conf` should be open to the outside.

**Step-by-step guide:** [deploy/README.md](deploy/README.md).

The GitHub Action [`deploy-backoffice.yml`](.github/workflows/deploy-backoffice.yml) is set up for the development
team's test server. It runs on a push to `back-office`, a branch that exists only in the development team's
repository, and can also be started by hand. It runs the checks, builds the three images, pushes them to Amazon ECR
and updates that server. To use it for another server, change its branch and set its AWS and server secrets.

## Moving a country from V2 to V3

A country on V2 has its stories in Meedan Check. The Backoffice has a **migration screen** that connects to the
country's Meedan Check workspace, shows what is missing in the Backoffice (for example verdicts or categories), fixes
it, and then **imports** the stories.

Then:
1. Point the website's "Submit a story" form at the new Triage address (`/triage/submit-story`).
2. Point WhatsApp and Messenger webhooks at Triage (`/triage/tipline/whatsapp/webhook`,
   `/triage/tipline/messenger/webhook`).
3. Turn off the V2 Publisher and Triage once the team works in the Backoffice.

## Tests and checks

```bash
npm run lint
npm test
npm run build
```

`deploy-backoffice.yml` runs the checks in [`ci.yml`](.github/workflows/ci.yml) before each deployment. They do not
run on pull requests. Besides lint, typecheck, tests and build, they run the database migrations on an empty
database and fail if a table change has no migration. To write one:

```bash
npm run db:migration:generate -- libs/backoffice-db/src/lib/migrations/<Name>
```

Then add it to `libs/backoffice-db/src/lib/migrations/index.ts`.

## More documentation

- [VERSIONS.md](VERSIONS.md): what changed between V1, V2 and V3
- [Backoffice API](apps/backoffice/README.md): sign-in, users, rate limits, audit log, database
- [Backoffice web app](apps/backoffice-web/README.md)
- [Triage](apps/triage/README.md): website form, WhatsApp, Messenger, radio
- [Deployment](deploy/README.md)
- The GraphQL schema is in [`apps/backoffice/schema.gql`](apps/backoffice/schema.gql)

## Governance and support

![undp-logo-blue](https://user-images.githubusercontent.com/109564/160651473-6d8daf4d-77fa-41ff-855c-43a0512353b6.svg)
With funding, coordination and support from the [United Nations Development Programme](https://www.undp.org).

UNDP is responsible for managing the application, including availability, failures, capacity, performance, backups
and monitoring. UNDP also provides user support, and may ask [UNICC](https://www.unicc.org) for help.

## License

[GNU Affero General Public License v3.0](LICENSE)

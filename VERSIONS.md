# iVerify versions

iVerify has gone through three big versions. This page explains, in plain words, what each one is and
what changed.

| Version | In short | Get the code | Status |
|---|---|---|---|
| **V1** | The first iVerify, built around Meedan Check, with a dashboard | [`v1.0.0`](https://github.com/undp/iVerify-Apps/releases/tag/v1.0.0) | Retired |
| **V2** | The same idea made simpler, cheaper and easier to roll out to new countries | [`v2.0.0`](https://github.com/undp/iVerify-Apps/releases/tag/v2.0.0) | Still running in countries that have not moved to V3 |
| **V3** | iVerify's own Backoffice. Meedan Check is no longer needed | `main` branch, or [`v3.0.0`](https://github.com/undp/iVerify-Apps/releases/tag/v3.0.0) | Latest |

---

## V1 – The first model (2021–2022)

This is how iVerify was first built.

- Fact-checkers did all their work in **Meedan Check**, an outside tool.
- When a fact-check was published in Meedan Check, the **Publisher** app posted it as an article on the
  country's **WordPress** website.
- The **Triage** app scanned social media through **CrowdTangle** and used **Perspective** to spot toxic
  posts and hate speech, then sent them to Meedan Check for review.
- People could send a story to check through a form on the website.
- There was also an **analytics dashboard** (an Angular website plus its own API) that needed a **MySQL
  database**.

It was first used in Zambia, then in Honduras and Kenya. (The old release notes called these v1.0, v2.0
and v3.0. They are all part of V1 here. The old `v2.0` tag, the "Honduras" release of 2022, is not V2.)

---

## V2 – Changes we made (2023–2025)

V2 kept Meedan Check at the centre but made the system lighter and added what countries asked for.

**Simpler to run**
- The analytics dashboard and its MySQL database are **no longer used**. Only two apps run now:
  **Publisher** and **Triage**. There is no database to look after. (The dashboard's code, `apps/api` and
  `apps/iverify`, is still in the V2 code but is not deployed.)
- Each country's settings live in **one `.env` file**.
- Two ways to deploy: **AWS** (ECS, with GitHub Actions building and pushing the images) or **Docker on a
  single server** (with nginx and SSL).

**Better story submission**
- People can **attach files and images** when they send a story. Files are kept in **Amazon S3** and
  linked in Meedan Check.
- The person who sent the story gets an **email** when the fact-check is published.
- The submit form is protected with an **API key / token**.

**More content and reach**
- **Newsletter**: subscribers get an email with the latest fact-checks.
- **United Wave radio**: radio messages are pulled in automatically and turned into items to check.
- **More languages**: French and Spanish support, translated labels and email templates, and the toxicity
  check in the country's language.
- Rich text (formatting) in the fact-check explanation, configurable tags and categories.

**Fixes**
- Stopped posts sometimes being published twice, kept up with Meedan API changes, and many smaller fixes.

Countries on V2 include Sierra Leone, Malawi, Honduras, Kenya and Pakistan.

---

## V3 – Latest: the iVerify Backoffice (2025–now)

V3 replaces Meedan Check with iVerify's **own Backoffice**. Fact-checkers now do everything inside
iVerify.

**New apps**
- **Backoffice API** (`apps/backoffice`): a NestJS app with its own **PostgreSQL database**. All stories
  are stored here.
- **Backoffice web app** (`apps/backoffice-web`): a **React** website where staff log in and work on
  stories.
- **Triage** stays, and now sends stories to the Backoffice instead of Meedan Check.
- The old Publisher app and the Meedan Check client are **removed** in V3. Publishing to
  WordPress is now done by the Backoffice.

**What fact-checkers can do**
- Log in with their own account. **Roles and permissions** (Admin, Editor, Senior Editor, Supervisor,
  Senior Supervisor and Fact-Checker) decide what each person can see and do.
- See every story that comes in on an **Intake** page, then **admit** or **reject** it. Similar or
  repeated claims are suggested so work is not done twice.
- Take a story through clear **steps**: research, writing, review and publishing.
- Write with a **rich text editor**, add references, photos, videos, audio and PDFs as evidence.
- Search a claim's images with **Google Lens or TinEye**.
- Pick a **verdict**, have an editor review and approve it, then **publish, update or unpublish** it on
  WordPress in one click.
- See a **preview** of how the article will look on the website before it goes out.
- Download a **share card** and copy ready-made posts for social media.
- Mark **sensitive stories** so only people with the right permission can see them.

**How stories come in**
- The **website form** (any file up to 50 MB).
- **WhatsApp** and **Facebook Messenger** tiplines, each with its own switch and setup page.

**Other**
- Works in **several languages**, chosen per country.
- Works on **phones** as well as computers.
- Simple counts on the dashboard instead of a heavy analytics site.
- A **migration screen** that reads an existing Meedan Check workspace, shows what is missing and
  **imports** it, so a V2 country can move to V3.

---

## How to get each version

`main` always has the latest version (V3). For an older version, use its tag:

```bash
git clone --branch v2.0.0 https://github.com/undp/iVerify-Apps.git   # V2
git clone --branch v1.0.0 https://github.com/undp/iVerify-Apps.git   # V1
```

If you already have a copy, run `git fetch --tags` and then `git checkout v2.0.0` (or the version you need).

A tag never changes. To fix or update a country that still runs V2, work on the `v2` branch and make a new
V2 release from it.

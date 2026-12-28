# Triage

NestJS service that takes in every submission for a country and records it: the website's "Submit a story" form, the
radio monitoring feed and the WhatsApp tipline. It serves everything under `/triage`.

## Where submissions go

Submissions are written straight into the back office's database as intakes. Triage connects to its PostgreSQL database (only when it first needs it) and records
intakes with the back office's own entities and the `IntakeRecorder` from `libs/backoffice-db`: the checks, the
`INTAKE-<year>-<n>` IDs and retries. The back office owns the tables and runs their migrations; triage never does.

| Setting             | What it is                                                      |
| ------------------- | --------------------------------------------------------------- |
| `DATABASE_HOST`     | The back office's database server                               |
| `DATABASE_PORT`     | Optional, 5432 by default                                       |
| `DATABASE_NAME`     | The back office's database                                      |
| `DATABASE_USER`     | `triage`, the restricted role below, not the back office's user |
| `DATABASE_PASSWORD` | That role's password                                            |

**The database role.** The back office's migrations make the `triage` role and give it only what it needs:

- read and insert intakes, and use the ID counter;
- read the tipline switches, menu, messages and languages;
- record the WhatsApp status and each person's place in the conversation.

It has no access to users, stories or anything else. The role is made without a login: switch it on once per country
with the password from that country's secrets (`ALTER ROLE triage LOGIN PASSWORD '...'`), and give triage the same
password. See the back office's README (Database) for the details.

**Files.** Files sent with the website form go to the bucket under `triage/` and are public, as before (`S3_BUCKET`,
`S3_KEY_PREFIX`, `S3_OBJECT_ACL`). Files sent to the tipline go under `tipline/` and are private: staff see them through the
back office. Triage and the back office must use the **same bucket and key prefix**.

**Website form.** `POST /triage/submit-story` (with an API key or a submit-story token) answers with the intake:
`{ id, intakeId, state, created }`. A submission that cannot be recorded (a bad link, nothing to check) gets 400 with
the reason. The form may send up to 5 files of 50 MB each, of any type; they are written to the temporary folder while
the request is handled (not kept in memory) and removed afterwards, and stored as downloads. The edge proxy accepts up to
260 MB on this address (`deploy/nginx/edge.conf`) and limits how often one address may ask for a token or send a tip.

**Radio.** With `ENABLE_RADIO_MESSAGE=true`, every two hours the newest radio intake says where to go on from. Each
post gets a reference made from its content, so a post sent twice makes one intake.

## WhatsApp tipline

The bot runs here; the back office only holds what admins set (whether WhatsApp is switched on, the menu, the messages)
and shows the status triage records. It needs the back office as the intake target.

Create a Meta app with WhatsApp and a system user, then set all four of these, or none:

| Setting                    | What it is                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `WHATSAPP_ACCESS_TOKEN`    | The permanent token of the system user                                                |
| `WHATSAPP_PHONE_NUMBER_ID` | The ID of the business phone number (not the number)                                  |
| `WHATSAPP_VERIFY_TOKEN`    | A word of your choosing that Meta sends when it checks the webhook address            |
| `WHATSAPP_APP_SECRET`      | The Meta app's secret; every message is signed with it                                |
| `WHATSAPP_API_VERSION`     | Optional, `v21.0` by default                                                          |
| `WHATSAPP_GRAPH_URL`       | Optional, `https://graph.facebook.com`; only changed to try things against a stand-in |

In the Meta app, give the webhook the public address of triage followed by **`/triage/tipline/whatsapp/webhook`**, with
the verify token, and subscribe to `messages`.

- **The webhook.** The GET answers Meta's check when the verify token matches. The POST takes the messages. It has no
  sign-in, so the `X-Hub-Signature-256` header (an HMAC of the exact body with the app secret) is what makes a call
  believable: an unsigned or wrongly signed call gets 401. A believed call is always answered 200, so Meta does not
  send the same messages again.
- **The bot.** A person who writes is welcomed with the menu. "Submit a claim" asks for the claim and the next message
  becomes the intake; an option that replies sends its fixed text. A file, or a message with a link, is taken as a claim
  at once. The claim is thanked once: the WhatsApp message ID is the intake's external reference. While WhatsApp is
  switched off in the back office, the bot only sends the "inactive" message. It answers in the system's default language.
- **What is kept.** The intake holds the text, the first link and a reference to any file (up to 16 MB), never the phone
  number; people are known by a hash of it. Each file also gets a fingerprint (SHA-256 of its content, `attachmentHashes`),
  which lets the back office recognise the same file sent again. The website form does the same for its files.
- **The status.** On start and every five minutes triage asks Meta about the number and records the answer for the
  back office's tipline settings.

**Trying it without Meta:** `node apps/triage/tools/mock-whatsapp.mjs` starts a stand-in for the Graph API on port 4040
(see the top of the file for the settings to start triage with). `POST /send-to-webhook?url=...&secret=...` signs a body
and sends it to the webhook as Meta would, and `GET /sent` shows what the bot answered.

Not built: Messenger, replies in the person's own language, and WhatsApp templates.

## Messenger tipline

The same bot as WhatsApp's answers on a Facebook Page (the conversation, the menu and the messages are shared, and the
claims become intakes of the channel `messenger`). Add the Messenger product to the Meta app and connect the Page, then set
these two, or none; the verify token and the app secret are the WhatsApp ones unless you set their own:

| Setting                       | What it is                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `MESSENGER_PAGE_ACCESS_TOKEN` | The access token of the Page (a system user's token for the Page does not expire)  |
| `MESSENGER_PAGE_ID`           | The ID of the Facebook Page people write to                                        |
| `MESSENGER_VERIFY_TOKEN`      | Optional; the word Meta sends when it checks the address (`WHATSAPP_VERIFY_TOKEN`) |
| `MESSENGER_APP_SECRET`        | Optional; the Meta app's secret (`WHATSAPP_APP_SECRET`)                            |
| `MESSENGER_API_VERSION`       | Optional, the WhatsApp one, or `v21.0`                                             |
| `MESSENGER_GRAPH_URL`         | Optional, the WhatsApp one, or `https://graph.facebook.com`; for a stand-in        |

In the Meta app, under Messenger, give the Page's webhook the public address of triage followed by
**`/triage/tipline/messenger/webhook`**, with the verify token, and subscribe to `messages` and `messaging_postbacks`. Then
subscribe the app to the Page itself (`POST /<page id>/subscribed_apps?subscribed_fields=messages,messaging_postbacks`
with the Page token, request 4 of the `messenger-meta-setup` Postman collection): Meta sends a Page's messages only to
apps subscribed to that Page, and triage's status check shows when it does not. While the app is in development mode only
people with a role on the app (admin, developer, tester) can write to the Page; for everyone else the app needs
`pages_messaging` approved by Meta (App Review), which is the client's step (G31).

Menu options are quick replies on Messenger (up to 13; titles are cut to 20 characters), the bot answers within the 24
hours Messenger allows after a person writes, files are fetched from the addresses in the message and kept like the
WhatsApp ones, and a message of several files is one intake. Nothing keeps the person's page-scoped ID: they are known by
a hash of it.

## Running and testing

```bash
npx nx serve triage          # http://localhost:3335/triage
npx nx test triage
npx nx run backoffice-db:test-db  # the intake recorder and tipline store against a migrated database (DATABASE_*,
                                  # and TRIAGE_DATABASE_PASSWORD to also run them as the triage role)
```

/**
 * The intake recorder and the tipline store against a real backoffice database, migrated (DATABASE_* settings). Each
 * test runs in a transaction that is rolled back, so nothing is left behind; the stores' own transactions become
 * savepoints inside it. Only the test of requests arriving together uses separate connections, and it removes what it
 * made. With TRIAGE_DATABASE_PASSWORD set (the migrations then let the triage role log in), the stores are also run as
 * the triage role, to show the grants the migrations give it are enough.
 *
 *   npx nx run backoffice-db:test-db
 */
import { DataSource, EntityManager } from 'typeorm';
import { IntakeRecorder } from './intake-recorder';
import { TiplineStore } from './tipline-store';
import { buildDataSourceOptions } from './typeorm.config';

const connect = (user: string, password: string) =>
  new DataSource(
    buildDataSourceOptions({
      host: process.env.DATABASE_HOST ?? 'localhost',
      port: Number(process.env.DATABASE_PORT ?? 5432),
      user,
      password,
      name: process.env.DATABASE_NAME ?? 'iverify_backoffice',
    }),
  );

/** Runs `work` in a transaction that is always rolled back. */
async function rolledBack(
  dataSource: DataSource,
  work: (manager: EntityManager) => Promise<void>,
): Promise<void> {
  const runner = dataSource.createQueryRunner();
  await runner.connect();
  await runner.startTransaction();
  try {
    await work(runner.manager);
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
}

const owner = connect(
  process.env.DATABASE_USER as string,
  process.env.DATABASE_PASSWORD as string,
);

beforeAll(() => owner.initialize());
afterAll(() => owner.destroy());

describe('IntakeRecorder', () => {
  it('records an intake that the backoffice can read, with the next Intake ID of the year', () =>
    rolledBack(owner, async (manager) => {
      const recorder = new IntakeRecorder(manager);
      const year = new Date().getUTCFullYear();

      const first = await recorder.receive({
        channel: 'website',
        url: 'https://www.example.com/post?utm_source=x',
        content: 'Is this true?',
        email: 'Person@Example.org',
        attachmentUrls: ['/tipline/media/wamid.1'],
      });
      const second = await recorder.receive({
        channel: 'radio',
        content: 'Heard',
      });

      expect(first.created).toBe(true);
      expect(first.intake.intakeId).toMatch(
        new RegExp(`^INTAKE-${year}-\\d{4,}$`),
      );
      const number = (id: string) => Number(id.split('-')[2]);
      expect(number(second.intake.intakeId)).toBe(
        number(first.intake.intakeId) + 1,
      );

      const [row] = await manager.query(
        `SELECT * FROM "intakes" WHERE "id" = $1`,
        [first.intake.id],
      );
      expect(row).toMatchObject({
        channel: 'website',
        normalisedUrl: 'example.com/post',
        description: 'Is this true?',
        senderEmail: 'person@example.org',
        attachmentUrls: ['/tipline/media/wamid.1'],
        state: 'new',
        storyId: null,
      });
    }));

  it('answers a retry with the intake it already made, and knows the newest of a channel', () =>
    rolledBack(owner, async (manager) => {
      const recorder = new IntakeRecorder(manager);
      const channel = `test-${Date.now()}`;
      const request = {
        channel,
        content: 'x',
        externalReference: 'wamid.retry',
        receivedAt: new Date('2026-02-01T00:00:00Z'),
      };
      const first = await recorder.receive(request);
      await expect(recorder.receive(request)).resolves.toEqual({
        intake: first.intake,
        created: false,
      });
      await recorder.receive({
        channel,
        content: 'older',
        receivedAt: new Date('2026-01-01T00:00:00Z'),
      });
      await expect(recorder.latestReceivedAt(channel)).resolves.toEqual(
        new Date('2026-02-01T00:00:00Z'),
      );
    }));

  it('gives requests that arrive together different numbers, and one intake for one reference', async () => {
    const recorder = new IntakeRecorder(owner.manager);
    const channel = `test-${Date.now()}`;
    try {
      const results = await Promise.all([
        recorder.receive({ channel, content: 'a', externalReference: 'same' }),
        recorder.receive({ channel, content: 'a', externalReference: 'same' }),
        recorder.receive({ channel, content: 'b' }),
        recorder.receive({ channel, content: 'c' }),
      ]);
      expect(results[0].intake.id).toBe(results[1].intake.id);
      expect(results.filter((result) => result.created)).toHaveLength(3);
      expect(new Set(results.map((r) => r.intake.intakeId)).size).toBe(3);
    } finally {
      await owner.query(`DELETE FROM "intakes" WHERE "channel" = $1`, [
        channel,
      ]);
    }
  });
});

describe('TiplineStore', () => {
  it('reads the switches as the backoffice sets them', () =>
    rolledBack(owner, async (manager) => {
      await manager.query(
        `UPDATE "tipline_settings" SET "whatsappEnabled" = false, "messengerEnabled" = true WHERE "id" = 1`,
      );
      const store = new TiplineStore(manager);
      await expect(store.channelEnabled('whatsapp')).resolves.toBe(false);
      await expect(store.channelEnabled('messenger')).resolves.toBe(true);
    }));

  it('gives the texts and the menu in a language, falling back through its base language to English', () =>
    rolledBack(owner, async (manager) => {
      const store = new TiplineStore(manager);
      const [french] = await manager.query(
        `SELECT "id" FROM "languages" WHERE "code" = 'fr'`,
      );
      const [welcome] = await manager.query(
        `SELECT "id" FROM "tipline_messages" WHERE "key" = 'welcome'`,
      );
      await manager.query(
        `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value")
         VALUES ($1, 'tipline_message', $2, 'text', 'Bienvenue')
         ON CONFLICT ("languageId", "entityType", "entityId", "field") DO UPDATE SET "value" = 'Bienvenue'`,
        [french.id, welcome.id],
      );
      await manager.query(
        `INSERT INTO "languages" ("code", "name", "baseLanguageId", "isBuiltIn", "isDefault")
         VALUES ('fr-ci', 'Français (CI)', $1, false, false)`,
        [french.id],
      );

      const english = await store.botTexts('en');
      const ivorian = await store.botTexts('fr-ci');
      expect(english['welcome']).toMatch(/Welcome/);
      expect((await store.botTexts('fr'))['welcome']).toBe('Bienvenue');
      expect(ivorian['welcome']).toBe('Bienvenue');
      // Not in French: English
      expect(ivorian['acknowledgement']).toBe(english['acknowledgement']);
      // A language the system does not have: English
      expect((await store.botTexts('xx'))['welcome']).toBe(english['welcome']);

      const menu = await store.botMenu('fr-ci');
      expect(menu.length).toBeGreaterThan(0);
      expect(menu.every((item) => item.label)).toBe(true);
      await expect(store.defaultLanguage()).resolves.toMatch(/^[a-z]/);
    }));

  it('keeps where a person is in the conversation, and records the WhatsApp status', () =>
    rolledBack(owner, async (manager) => {
      const store = new TiplineStore(manager);
      const person = `test-${Date.now()}`;
      await expect(store.conversationState(person)).resolves.toBe('idle');
      await store.setConversationState(person, 'awaiting_claim');
      await expect(store.conversationState(person)).resolves.toBe(
        'awaiting_claim',
      );

      const status = {
        configured: true,
        online: false,
        displayPhoneNumber: null,
        verifiedName: null,
        entryPoint: null,
        error: 'Invalid OAuth access token',
      };
      await store.recordStatus('whatsapp', status);
      const [row] = await manager.query(
        `SELECT "whatsappStatus", "whatsappCheckedAt" FROM "tipline_settings" WHERE "id" = 1`,
      );
      expect(row.whatsappStatus).toEqual(status);
      expect(row.whatsappCheckedAt).toBeInstanceOf(Date);
    }));

  it("records the status of the Messenger Page apart from WhatsApp's", () =>
    rolledBack(owner, async (manager) => {
      const store = new TiplineStore(manager);
      const status = {
        configured: true,
        online: true,
        displayPhoneNumber: null,
        verifiedName: 'iVerify Tipline',
        entryPoint: 'https://m.me/iverify',
        error: null,
      };
      await store.recordStatus('messenger', status);
      const [row] = await manager.query(
        `SELECT "messengerStatus", "messengerCheckedAt" FROM "tipline_settings" WHERE "id" = 1`,
      );
      expect(row.messengerStatus).toEqual(status);
      expect(row.messengerCheckedAt).toBeInstanceOf(Date);
    }));
});

const triagePassword = process.env.TRIAGE_DATABASE_PASSWORD;

(triagePassword ? describe : describe.skip)('as the triage role', () => {
  const triage = connect('triage', triagePassword as string);
  beforeAll(() => triage.initialize());
  afterAll(() => triage.destroy());

  it('can do everything triage does', () =>
    rolledBack(triage, async (manager) => {
      const recorder = new IntakeRecorder(manager);
      const store = new TiplineStore(manager);
      const request = {
        channel: 'whatsapp',
        content: 'grant check',
        externalReference: `grant-${Date.now()}`,
      };
      expect((await recorder.receive(request)).created).toBe(true);
      expect((await recorder.receive(request)).created).toBe(false);
      await recorder.latestReceivedAt('whatsapp');
      await store.channelEnabled('whatsapp');
      await store.defaultLanguage();
      expect(Object.keys(await store.botTexts('fr')).length).toBeGreaterThan(0);
      await store.botMenu('en');
      await store.setConversationState(request.externalReference, 'idle');
      await store.conversationState(request.externalReference);
      const none = {
        configured: false,
        online: false,
        displayPhoneNumber: null,
        verifiedName: null,
        entryPoint: null,
        error: null,
      };
      await store.recordStatus('whatsapp', none);
      await store.recordStatus('messenger', none);
    }));

  it.each([
    `SELECT 1 FROM "users" LIMIT 1`,
    `SELECT 1 FROM "stories" LIMIT 1`,
    `UPDATE "tipline_settings" SET "whatsappEnabled" = false`,
    `DELETE FROM "intakes" WHERE false`,
  ])('may not: %s', (statement) =>
    rolledBack(triage, async (manager) => {
      await expect(manager.query(statement)).rejects.toThrow(
        /permission denied/,
      );
    }),
  );
});

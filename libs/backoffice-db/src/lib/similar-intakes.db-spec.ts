/**
 * The search for the same claim sent again, against a real migrated database (DATABASE_* settings): the text tidying
 * function, the word index and the letter-group comparison the migration sets up. Each test runs in a transaction that
 * is rolled back.
 *
 *   npx nx run backoffice-db:test-db
 */
import { DataSource, EntityManager } from 'typeorm';
import { IntakeRecorder } from './intake-recorder';
import { SIMILAR_TEXT_SQL } from './similar-text';
import { buildDataSourceOptions } from './typeorm.config';

const owner = new DataSource(
  buildDataSourceOptions({
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: Number(process.env.DATABASE_PORT ?? 5432),
    user: process.env.DATABASE_USER as string,
    password: process.env.DATABASE_PASSWORD as string,
    name: process.env.DATABASE_NAME ?? 'iverify_backoffice',
  }),
);

beforeAll(() => owner.initialize());
afterAll(() => owner.destroy());

/** Runs `work` in a transaction that is always rolled back. */
async function rolledBack(
  work: (manager: EntityManager) => Promise<void>,
): Promise<void> {
  const runner = owner.createQueryRunner();
  await runner.connect();
  await runner.startTransaction();
  try {
    await work(runner.manager);
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
}

/**
 * A made-up word, new each run, so that what else is in the database (a developer's own intakes, say) never takes a
 * place among the five answers.
 */
const word = () => `zq${Math.random().toString(36).slice(2, 10)}`;
const [A, B, C] = [word(), word(), word()];
const CLAIM = `The ${A} bank has introduced a new ${B} banknote that replaces the old notes from ${C}.`;
const CHICHEWA = `Boma lipereka feteleza ${A} ku banja lililonse chaka chino kuyambira mwezi wa ${B} ku dziko ${C}.`;

describe('the search for the same claim sent again', () => {
  const record = async (manager: EntityManager, content: string) =>
    (await new IntakeRecorder(manager).receive({ channel: 'website', content }))
      .intake.id;
  const search = async (manager: EntityManager, id: string) =>
    (await manager.query(SIMILAR_TEXT_SQL, [id])) as { id: string }[];

  it('finds the claim forwarded, mistyped, shortened and with words changed, and not another claim', () =>
    rolledBack(async (manager) => {
      const original = await record(manager, CLAIM);
      const forwarded = await record(
        manager,
        `FORWARDED MANY TIMES!! Please share before they delete it: ${CLAIM} Share to all your groups.`,
      );
      const mistyped = await record(
        manager,
        `the ${A} bnak has introducd a new ${B} banknote that replaces the old nots from ${C}`,
      );
      const shortened = await record(
        manager,
        `The ${A} bank has introduced a new ${B} banknote that replaces`,
      );
      const changed = await record(
        manager,
        `The ${A} bank has launched a new ${B} banknote which replaces the older notes from next ${C}.`,
      );
      // the same subject, a different claim
      const other = await record(
        manager,
        `The ${A} bank has withdrawn the 200 kwacha banknote and will stop printing it from March.`,
      );

      const found = (await search(manager, original)).map((row) => row.id);

      expect(found).toEqual(
        expect.arrayContaining([forwarded, mistyped, shortened, changed]),
      );
      expect(found).not.toContain(other);
      expect(found).not.toContain(original);
    }));

  it('reads ŵ as w, whatever the case and punctuation, in Chichewa', () =>
    rolledBack(async (manager) => {
      const original = await record(manager, CHICHEWA);
      const retyped = await record(
        manager,
        `BOMA LIPEREKA FETELEZA ${A.toUpperCase()} KU BANJA LILILONSE CHAKA CHINO, KUYAMBIRA MWEZI WA ${B.toUpperCase()} KU DZIKO ${C.toUpperCase()}!!!`,
      );
      const accented = await record(
        manager,
        `Boŵa lipereka feteleza ${A} ku banja lililonse chaka chino kuyambira mwezi wa ${B} ku dziko ${C}.`,
      );

      expect((await search(manager, original)).map((row) => row.id)).toEqual(
        expect.arrayContaining([retyped, accented]),
      );
    }));

  it('does not compare texts of fewer than eight words, on either side', () =>
    rolledBack(async (manager) => {
      const short = await record(manager, 'Is this true? Please check');
      await record(manager, 'Is this true? Please check');
      expect(await search(manager, short)).toEqual([]);

      // A short stored message found inside a long one is no reason to suggest it
      const long = await record(
        manager,
        'My neighbour says the government will close all the schools next week. Is this true? Please check',
      );
      expect(await search(manager, long)).toEqual([]);
    }));

  it('does not take long over texts of 20,000 characters, and still finds the copy', () =>
    rolledBack(async (manager) => {
      // Comparing letter groups grows with the square of the length: only the start of each text is compared
      const chain = Array.from({ length: 1900 }, word)
        .join(' ')
        .slice(0, 19000);
      const original = await record(manager, `${CLAIM} ${chain}`);
      const copies: string[] = [];
      for (let i = 0; i < 40; i += 1) {
        copies.push(await record(manager, `Forwarded ${i}: ${CLAIM} ${chain}`));
      }

      const started = Date.now();
      const found = (await search(manager, original)).map((row) => row.id);

      expect(Date.now() - started).toBeLessThan(3000);
      expect(found.length).toBe(5);
      expect(copies).toEqual(expect.arrayContaining(found));
    }));

  it('does not suggest the placeholder the tipline writes when a file could not be kept', () =>
    rolledBack(async (manager) => {
      const placeholder = '[image received, but it could not be saved]';
      const first = await record(manager, placeholder);
      await record(manager, placeholder);
      expect(await search(manager, first)).toEqual([]);
    }));

  it('finds nothing for an intake that has no text, and ignores web addresses', () =>
    rolledBack(async (manager) => {
      const noText = (
        await new IntakeRecorder(manager).receive({
          channel: 'website',
          url: 'https://example.com/a-post',
        })
      ).intake.id;
      expect(await search(manager, noText)).toEqual([]);

      const first = await record(
        manager,
        `${CLAIM} https://example.com/one?utm_source=a`,
      );
      const second = await record(
        manager,
        `${CLAIM} https://other.example.org/two`,
      );
      expect((await search(manager, first)).map((row) => row.id)).toContain(
        second,
      );
    }));

  it('finds files with a fingerprint in common, and ignores the files that have none', () =>
    rolledBack(async (manager) => {
      const fingerprint = 'a'.repeat(64);
      const recorder = new IntakeRecorder(manager);
      const sent = (attachmentHashes: string[]) =>
        recorder.receive({
          channel: 'whatsapp',
          attachmentUrls: attachmentHashes.map(
            (_, index) => `/tipline/media/m${Math.random()}.${index}`,
          ),
          attachmentHashes,
        });
      const first = (await sent([fingerprint])).intake.id;
      const second = (await sent(['', fingerprint])).intake.id;
      await sent(['']);

      const found: { id: string }[] = await manager.query(
        `SELECT "id" FROM "intakes" WHERE "attachmentHashes" && ARRAY[$1]::text[] AND "id" <> $2`,
        [fingerprint, first],
      );
      expect(found.map((row) => row.id)).toEqual([second]);
    }));
});

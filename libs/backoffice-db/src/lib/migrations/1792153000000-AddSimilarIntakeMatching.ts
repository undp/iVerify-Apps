import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * What the Admit popup needs to suggest the same claim sent again: the fingerprint of each attached file, and a way to
 * compare texts by their words and letters.
 *
 * `intake_match_text` is the one place that says how a text is tidied before it is compared: lower case, web addresses
 * and punctuation gone, accents gone, and ŵ read as w (people type either). The index and the search both call it, so
 * they always agree. It needs a UTF-8 database, which every deployment has.
 */
export class AddSimilarIntakeMatching1792153000000 implements MigrationInterface {
  name = 'AddSimilarIntakeMatching1792153000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await queryRunner.query(
      `ALTER TABLE "intakes" ADD "attachmentHashes" text array NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_ATTACHMENT_HASHES" ON "intakes" USING gin ("attachmentHashes")`,
    );
    await queryRunner.query(`
      CREATE FUNCTION "intake_match_text"(text) RETURNS text
      LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
        SELECT btrim(regexp_replace(
          lower(translate(
            regexp_replace(coalesce($1, ''), 'https?://\\S+', ' ', 'gi'),
            'ŴŵÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ',
            'WwAAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyy'
          )),
          '[^[:alnum:]]+', ' ', 'g'
        ))
      $$
    `);
    // The words of a text, to shortlist the intakes worth comparing letter by letter
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_MATCH_WORDS" ON "intakes" USING gin (to_tsvector('simple', "intake_match_text"("description")))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_INTAKES_MATCH_WORDS"`);
    await queryRunner.query(`DROP FUNCTION "intake_match_text"(text)`);
    await queryRunner.query(`DROP INDEX "IDX_INTAKES_ATTACHMENT_HASHES"`);
    await queryRunner.query(
      `ALTER TABLE "intakes" DROP COLUMN "attachmentHashes"`,
    );
    // pg_trgm is left installed: something else may use it
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The verdict a fact-checker proposes while writing the report (`stories.proposedVerdictId`). The verdict the editor gives in
 * the review stays in `verdictId`. Like it, the proposed one is a foreign key that refuses the deletion of a verdict a story
 * uses. Existing stories have none.
 */
export class AddProposedVerdict1792155000000 implements MigrationInterface {
  name = 'AddProposedVerdict1792155000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stories" ADD "proposedVerdictId" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_PROPOSED_VERDICT_ID" ON "stories"  ("proposedVerdictId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD CONSTRAINT "FK_STORIES_PROPOSED_VERDICT_ID" FOREIGN KEY ("proposedVerdictId") REFERENCES "verdicts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stories" DROP CONSTRAINT "FK_STORIES_PROPOSED_VERDICT_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_STORIES_PROPOSED_VERDICT_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP COLUMN "proposedVerdictId"`,
    );
  }
}

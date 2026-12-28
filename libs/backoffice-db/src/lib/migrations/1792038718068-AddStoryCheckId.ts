import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStoryCheckId1792038718068 implements MigrationInterface {
  name = 'AddStoryCheckId1792038718068';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "stories" ADD "checkId" integer`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_STORIES_CHECK_ID" ON "stories"  ("checkId") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_CHECK_ID"`);
    await queryRunner.query(`ALTER TABLE "stories" DROP COLUMN "checkId"`);
  }
}

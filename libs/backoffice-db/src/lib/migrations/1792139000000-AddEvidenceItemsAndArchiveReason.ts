import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEvidenceItemsAndArchiveReason1792139000000 implements MigrationInterface {
  name = 'AddEvidenceItemsAndArchiveReason1792139000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "stories" ADD "evidenceItems" jsonb`);
    await queryRunner.query(`ALTER TABLE "stories" ADD "archivedReason" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stories" DROP COLUMN "archivedReason"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP COLUMN "evidenceItems"`,
    );
  }
}

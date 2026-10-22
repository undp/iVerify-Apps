import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDefaultLanguage1792137000000 implements MigrationInterface {
  name = 'AddDefaultLanguage1792137000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "languages" ADD "isDefault" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `UPDATE "languages" SET "isDefault" = true WHERE "code" = 'en'`,
    );
    // At most one default, whatever the code does
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_LANGUAGES_DEFAULT" ON "languages" ("isDefault") WHERE "isDefault"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_LANGUAGES_DEFAULT"`);
    await queryRunner.query(`ALTER TABLE "languages" DROP COLUMN "isDefault"`);
  }
}

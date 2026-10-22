import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRoleKey1792134000000 implements MigrationInterface {
  name = 'AddRoleKey1792134000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "roles" ADD "key" character varying(50)`,
    );
    // The key of the roles made so far is their name in capitals (Fact-Checker becomes FACT_CHECKER); two names
    // that come to the same key get the first characters of their id added, so the keys are unique
    await queryRunner.query(`
      UPDATE "roles" SET "key" = base."key"
      FROM (
        SELECT "id",
          CASE WHEN COUNT(*) OVER (PARTITION BY raw."key") > 1
            THEN LEFT(raw."key", 41) || '_' || UPPER(LEFT(REPLACE(raw."id"::text, '-', ''), 8))
            ELSE raw."key" END AS "key"
        FROM (
          SELECT "id",
            COALESCE(NULLIF(LEFT(TRIM(BOTH '_' FROM UPPER(REGEXP_REPLACE("name", '[^A-Za-z0-9]+', '_', 'g'))), 50), ''), 'ROLE') AS "key"
          FROM "roles"
        ) raw
      ) base
      WHERE "roles"."id" = base."id"
    `);
    await queryRunner.query(
      `ALTER TABLE "roles" ALTER COLUMN "key" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "roles" ADD CONSTRAINT "UQ_ROLES_KEY" UNIQUE ("key")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "roles" DROP CONSTRAINT "UQ_ROLES_KEY"`,
    );
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN "key"`);
  }
}

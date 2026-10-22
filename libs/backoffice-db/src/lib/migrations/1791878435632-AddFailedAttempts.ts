import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFailedAttempts1791878435632 implements MigrationInterface {
  name = 'AddFailedAttempts1791878435632';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "failed_attempts" ("key" character varying(255) NOT NULL, "failures" integer NOT NULL, "windowStartedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lockedUntil" TIMESTAMP WITH TIME ZONE, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_FAILED_ATTEMPTS" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_FAILED_ATTEMPTS_UPDATED_AT" ON "failed_attempts"  ("updatedAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_FAILED_ATTEMPTS_UPDATED_AT"`,
    );
    await queryRunner.query(`DROP TABLE "failed_attempts"`);
  }
}

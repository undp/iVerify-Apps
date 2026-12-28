import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotifications1792046705953 implements MigrationInterface {
  name = 'AddNotifications1792046705953';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "digest_runs" ("runDate" date NOT NULL, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "finishedAt" TIMESTAMP WITH TIME ZONE, "subscribers" integer, "items" integer, "error" text, CONSTRAINT "PK_DIGEST_RUNS" PRIMARY KEY ("runDate"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "intakes" ADD "publishedNotifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "intakes" DROP COLUMN "publishedNotifiedAt"`,
    );
    await queryRunner.query(`DROP TABLE "digest_runs"`);
  }
}

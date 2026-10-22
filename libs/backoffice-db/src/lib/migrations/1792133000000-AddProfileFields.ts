import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProfileFields1792133000000 implements MigrationInterface {
  name = 'AddProfileFields1792133000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "passwordChangedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "language" character varying(10)`,
    );
    // Passwords set before this was kept count from when the account was made
    await queryRunner.query(
      `UPDATE "users" SET "passwordChangedAt" = "createdAt" WHERE "passwordHash" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "language"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "passwordChangedAt"`,
    );
  }
}

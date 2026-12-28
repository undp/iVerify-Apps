import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserAvatarsAndNotifications1792143000000 implements MigrationInterface {
  name = 'AddUserAvatarsAndNotifications1792143000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user_notifications" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "userId" uuid NOT NULL, "kind" character varying(40) NOT NULL, "payload" jsonb NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "readAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_USER_NOTIFICATIONS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_USER_NOTIFICATIONS_CREATED_AT_USER_ID" ON "user_notifications"  ("userId", "createdAt") `,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "avatarData" bytea`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD "avatarMimeType" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "avatarUpdatedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_notifications" ADD CONSTRAINT "FK_USER_NOTIFICATIONS_USER_ID" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_notifications" DROP CONSTRAINT "FK_USER_NOTIFICATIONS_USER_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "avatarUpdatedAt"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "avatarMimeType"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "avatarData"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_USER_NOTIFICATIONS_CREATED_AT_USER_ID"`,
    );
    await queryRunner.query(`DROP TABLE "user_notifications"`);
  }
}

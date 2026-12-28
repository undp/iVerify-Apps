import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserInvitations1792145000000 implements MigrationInterface {
  name = 'AddUserInvitations1792145000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user_invitations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "userId" uuid NOT NULL, "tokenHash" character varying(64) NOT NULL, "purpose" character varying(10) NOT NULL DEFAULT 'invite', "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "usedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_USER_INVITATIONS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_USER_INVITATIONS_TOKEN_HASH" ON "user_invitations"  ("tokenHash") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_USER_INVITATIONS_CREATED_AT_USER_ID" ON "user_invitations"  ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `ALTER TABLE "user_invitations" ADD CONSTRAINT "FK_USER_INVITATIONS_USER_ID" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_invitations" DROP CONSTRAINT "FK_USER_INVITATIONS_USER_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_USER_INVITATIONS_CREATED_AT_USER_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_USER_INVITATIONS_TOKEN_HASH"`,
    );
    await queryRunner.query(`DROP TABLE "user_invitations"`);
  }
}

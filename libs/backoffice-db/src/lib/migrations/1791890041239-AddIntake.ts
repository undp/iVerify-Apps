import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIntake1791890041239 implements MigrationInterface {
  name = 'AddIntake1791890041239';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "id_counters" ("name" character varying(50) NOT NULL, "value" integer NOT NULL, CONSTRAINT "PK_ID_COUNTERS" PRIMARY KEY ("name"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "intakes" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "intakeId" character varying(30) NOT NULL, "channel" character varying(30) NOT NULL, "externalReference" character varying(200), "title" character varying(300), "description" text NOT NULL DEFAULT '', "url" text, "normalisedUrl" text, "attachmentUrls" text array NOT NULL DEFAULT '{}', "senderEmail" character varying(320), "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "state" character varying(20) NOT NULL DEFAULT 'new', "decidedAt" TIMESTAMP WITH TIME ZONE, "decidedById" uuid, "decidedByName" character varying(200), "rejectionReason" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_INTAKES_CHANNEL_EXTERNAL_REFERENCE" UNIQUE ("channel", "externalReference"), CONSTRAINT "PK_INTAKES" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_INTAKES_INTAKE_ID" ON "intakes"  ("intakeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_CHANNEL" ON "intakes"  ("channel") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_NORMALISED_URL" ON "intakes"  ("normalisedUrl") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_RECEIVED_AT_STATE" ON "intakes"  ("state", "receivedAt") `,
    );
    // Existing installs: whoever can admit intakes may see who sent them (a fresh install gets
    // this from the default roles)
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'intake.view_contact') WHERE 'intake.admit' = ANY("permissions") AND NOT 'intake.view_contact' = ANY("permissions")`,
    );
    // Admitting and rejecting are one permission now
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append(array_remove(array_remove("permissions", 'intake.admit'), 'intake.reject'), 'intake.manage') WHERE ('intake.admit' = ANY("permissions") OR 'intake.reject' = ANY("permissions")) AND NOT 'intake.manage' = ANY("permissions")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append(array_append(array_remove("permissions", 'intake.manage'), 'intake.admit'), 'intake.reject') WHERE 'intake.manage' = ANY("permissions")`,
    );
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_remove("permissions", 'intake.view_contact')`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_INTAKES_RECEIVED_AT_STATE"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_INTAKES_NORMALISED_URL"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_INTAKES_CHANNEL"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_INTAKES_INTAKE_ID"`);
    await queryRunner.query(`DROP TABLE "intakes"`);
    await queryRunner.query(`DROP TABLE "id_counters"`);
  }
}

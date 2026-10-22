import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddConfigurationTables1791885907642 implements MigrationInterface {
  name = 'AddConfigurationTables1791885907642';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "criteria" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "kind" character varying(20) NOT NULL, "position" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_CRITERIA" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_CRITERIA_KIND_POSITION" ON "criteria"  ("kind", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "languages" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" character varying(35) NOT NULL, "name" character varying(100) NOT NULL, "baseLanguageId" uuid, "isBuiltIn" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_LANGUAGES_CODE" UNIQUE ("code"), CONSTRAINT "PK_LANGUAGES" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "translations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "languageId" uuid NOT NULL, "entityType" character varying(50) NOT NULL, "entityId" character varying(64) NOT NULL, "field" character varying(50) NOT NULL, "value" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_TRANSLATIONS_ENTITY_ID_ENTITY_TYPE_FIELD_LANGUAGE_ID" UNIQUE ("languageId", "entityType", "entityId", "field"), CONSTRAINT "PK_TRANSLATIONS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_TRANSLATIONS_ENTITY_ID_ENTITY_TYPE" ON "translations"  ("entityType", "entityId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "verdicts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "iconData" bytea, "iconMimeType" character varying(50), "iconUpdatedAt" TIMESTAMP WITH TIME ZONE, "colour" character varying(7) NOT NULL, "position" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_VERDICTS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "languages" ADD CONSTRAINT "FK_LANGUAGES_BASE_LANGUAGE_ID" FOREIGN KEY ("baseLanguageId") REFERENCES "languages"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "translations" ADD CONSTRAINT "FK_TRANSLATIONS_LANGUAGE_ID" FOREIGN KEY ("languageId") REFERENCES "languages"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "translations" DROP CONSTRAINT "FK_TRANSLATIONS_LANGUAGE_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "languages" DROP CONSTRAINT "FK_LANGUAGES_BASE_LANGUAGE_ID"`,
    );
    await queryRunner.query(`DROP TABLE "verdicts"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_TRANSLATIONS_ENTITY_ID_ENTITY_TYPE"`,
    );
    await queryRunner.query(`DROP TABLE "translations"`);
    await queryRunner.query(`DROP TABLE "languages"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_CRITERIA_KIND_POSITION"`);
    await queryRunner.query(`DROP TABLE "criteria"`);
  }
}

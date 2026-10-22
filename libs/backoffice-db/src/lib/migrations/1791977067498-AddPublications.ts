import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPublications1791977067498 implements MigrationInterface {
  name = 'AddPublications1791977067498';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "publications" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "storyId" uuid NOT NULL, "action" character varying(12) NOT NULL, "state" character varying(10) NOT NULL, "reference" text, "url" text, "contentHash" character varying(64), "remark" text, "attempts" integer NOT NULL DEFAULT '0', "lastError" text, "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "requestedById" uuid, "requestedByName" character varying(200), "requestedByEmail" character varying(320), "requestedIp" character varying(64), "requestedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "startedAt" TIMESTAMP WITH TIME ZONE, "finishedAt" TIMESTAMP WITH TIME ZONE, "publishedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "REL_PUBLICATIONS_STORY_ID" UNIQUE ("storyId"), CONSTRAINT "PK_PUBLICATIONS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_PUBLICATIONS_STORY_ID" ON "publications"  ("storyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_PUBLICATIONS_NEXT_ATTEMPT_AT_STATE" ON "publications"  ("state", "nextAttemptAt") `,
    );
    await queryRunner.query(
      `ALTER TABLE "publications" ADD CONSTRAINT "FK_PUBLICATIONS_STORY_ID" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "publications" DROP CONSTRAINT "FK_PUBLICATIONS_STORY_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_PUBLICATIONS_NEXT_ATTEMPT_AT_STATE"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_PUBLICATIONS_STORY_ID"`);
    await queryRunner.query(`DROP TABLE "publications"`);
  }
}

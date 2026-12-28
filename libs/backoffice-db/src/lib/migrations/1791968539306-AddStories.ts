import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStories1791968539306 implements MigrationInterface {
  name = 'AddStories1791968539306';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "position" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_CATEGORIES" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "storyId" character varying(30) NOT NULL, "title" character varying(300) NOT NULL, "description" text NOT NULL DEFAULT '', "status" character varying(20) NOT NULL DEFAULT 'pending', "assigneeId" uuid, "researchNotes" text NOT NULL DEFAULT '', "claim" text NOT NULL DEFAULT '', "subtitle" text NOT NULL DEFAULT '', "ratingJustification" text NOT NULL DEFAULT '', "evidenceAndReferences" text NOT NULL DEFAULT '', "tags" text array NOT NULL DEFAULT '{}', "verdictId" uuid, "categoryId" uuid, "version" integer NOT NULL DEFAULT '1', "submittedAt" TIMESTAMP WITH TIME ZONE, "archivedAt" TIMESTAMP WITH TIME ZONE, "archivedByName" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_STORIES" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_STORIES_STORY_ID" ON "stories"  ("storyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_STATUS" ON "stories"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_ASSIGNEE_ID" ON "stories"  ("assigneeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_VERDICT_ID" ON "stories"  ("verdictId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_CATEGORY_ID" ON "stories"  ("categoryId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_ARCHIVED_AT" ON "stories"  ("archivedAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORIES_ARCHIVED_AT_STATUS" ON "stories"  ("archivedAt", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "intake_checklist_results" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "intakeId" uuid NOT NULL, "criterionId" uuid, "text" character varying(300) NOT NULL, "position" integer NOT NULL DEFAULT '0', "checked" boolean NOT NULL, CONSTRAINT "UQ_INTAKE_CHECKLIST_RESULTS_CRITERION_ID_INTAKE_ID" UNIQUE ("intakeId", "criterionId"), CONSTRAINT "PK_INTAKE_CHECKLIST_RESULTS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKE_CHECKLIST_RESULTS_INTAKE_ID" ON "intake_checklist_results"  ("intakeId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "story_review_checks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "storyId" uuid NOT NULL, "criterionId" uuid, "text" character varying(300) NOT NULL, "position" integer NOT NULL DEFAULT '0', "checked" boolean NOT NULL, CONSTRAINT "UQ_STORY_REVIEW_CHECKS_CRITERION_ID_STORY_ID" UNIQUE ("storyId", "criterionId"), CONSTRAINT "PK_STORY_REVIEW_CHECKS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_STORY_REVIEW_CHECKS_STORY_ID" ON "story_review_checks"  ("storyId") `,
    );
    await queryRunner.query(`ALTER TABLE "intakes" ADD "storyId" uuid`);
    await queryRunner.query(
      `CREATE INDEX "IDX_INTAKES_STORY_ID" ON "intakes"  ("storyId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD CONSTRAINT "FK_STORIES_ASSIGNEE_ID" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD CONSTRAINT "FK_STORIES_VERDICT_ID" FOREIGN KEY ("verdictId") REFERENCES "verdicts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD CONSTRAINT "FK_STORIES_CATEGORY_ID" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "intakes" ADD CONSTRAINT "FK_INTAKES_STORY_ID" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "intake_checklist_results" ADD CONSTRAINT "FK_INTAKE_CHECKLIST_RESULTS_INTAKE_ID" FOREIGN KEY ("intakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "intake_checklist_results" ADD CONSTRAINT "FK_INTAKE_CHECKLIST_RESULTS_CRITERION_ID" FOREIGN KEY ("criterionId") REFERENCES "criteria"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" ADD CONSTRAINT "FK_STORY_REVIEW_CHECKS_STORY_ID" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" ADD CONSTRAINT "FK_STORY_REVIEW_CHECKS_CRITERION_ID" FOREIGN KEY ("criterionId") REFERENCES "criteria"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" DROP CONSTRAINT "FK_STORY_REVIEW_CHECKS_CRITERION_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" DROP CONSTRAINT "FK_STORY_REVIEW_CHECKS_STORY_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "intake_checklist_results" DROP CONSTRAINT "FK_INTAKE_CHECKLIST_RESULTS_CRITERION_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "intake_checklist_results" DROP CONSTRAINT "FK_INTAKE_CHECKLIST_RESULTS_INTAKE_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "intakes" DROP CONSTRAINT "FK_INTAKES_STORY_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP CONSTRAINT "FK_STORIES_CATEGORY_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP CONSTRAINT "FK_STORIES_VERDICT_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP CONSTRAINT "FK_STORIES_ASSIGNEE_ID"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_INTAKES_STORY_ID"`);
    await queryRunner.query(`ALTER TABLE "intakes" DROP COLUMN "storyId"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_STORY_REVIEW_CHECKS_STORY_ID"`,
    );
    await queryRunner.query(`DROP TABLE "story_review_checks"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_INTAKE_CHECKLIST_RESULTS_INTAKE_ID"`,
    );
    await queryRunner.query(`DROP TABLE "intake_checklist_results"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_STORIES_ARCHIVED_AT_STATUS"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_ARCHIVED_AT"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_CATEGORY_ID"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_VERDICT_ID"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_ASSIGNEE_ID"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_STATUS"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_STORIES_STORY_ID"`);
    await queryRunner.query(`DROP TABLE "stories"`);
    await queryRunner.query(`DROP TABLE "categories"`);
  }
}

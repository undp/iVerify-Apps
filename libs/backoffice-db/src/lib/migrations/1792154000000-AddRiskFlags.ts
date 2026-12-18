import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Optional questions on the intake checklist, and the flags they give a story.
 *
 * A checklist item can now be optional (`required`) and name a flag (`flag`); a ticked optional item adds its flag to the
 * story made at admission (`stories.flags`). Every item that exists is required, as before, except the two risk questions
 * of the delivered checklist, which are found by their English text and become optional flags: the one about a backlash
 * gives the sensitive flag, the one about signs of manipulation gives the manipulation flag. An installation whose admins
 * changed those texts keeps everything required and can set the two options in the configuration.
 */
export class AddRiskFlags1792154000000 implements MigrationInterface {
  name = 'AddRiskFlags1792154000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "criteria" ADD "required" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "criteria" ADD "flag" character varying(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD "flags" text array NOT NULL DEFAULT '{}'`,
    );
    for (const [text, flag] of [
      ['Could sharing or correcting it cause a backlash?', 'sensitive'],
      [
        'Are there signs of manipulation, such as edited media or coordinated sharing?',
        'manipulation',
      ],
    ]) {
      await queryRunner.query(
        `UPDATE "criteria" c SET "required" = false, "flag" = $2
         WHERE c."kind" = 'intake' AND EXISTS (
           SELECT 1 FROM "translations" t JOIN "languages" l ON l."id" = t."languageId"
           WHERE t."entityType" = 'criterion' AND t."entityId" = c."id"::text
             AND t."field" = 'text' AND l."code" = 'en' AND t."value" = $1)`,
        [text, flag],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "stories" DROP COLUMN "flags"`);
    await queryRunner.query(`ALTER TABLE "criteria" DROP COLUMN "flag"`);
    await queryRunner.query(`ALTER TABLE "criteria" DROP COLUMN "required"`);
  }
}

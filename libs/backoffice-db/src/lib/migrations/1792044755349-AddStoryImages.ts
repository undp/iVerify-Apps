import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStoryImages1792044755349 implements MigrationInterface {
  name = 'AddStoryImages1792044755349';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "story_images" ("storyId" uuid NOT NULL, "mimeType" character varying(50) NOT NULL, "width" integer NOT NULL, "height" integer NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_STORY_IMAGES" PRIMARY KEY ("storyId"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "story_settings" ("id" integer NOT NULL, "thumbnailMimeType" character varying(50) NOT NULL, "thumbnailUpdatedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "aspectWidth" integer NOT NULL DEFAULT '16', "aspectHeight" integer NOT NULL DEFAULT '9', CONSTRAINT "PK_STORY_SETTINGS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD "imageUpdatedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "story_images" ADD CONSTRAINT "FK_STORY_IMAGES_STORY_ID" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // The default thumbnail itself is a file in storage; the app puts the delivered one there when it starts
    await queryRunner.query(
      `INSERT INTO "story_settings" ("id", "thumbnailMimeType", "thumbnailUpdatedAt") VALUES (1, 'image/png', now())`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "story_images" DROP CONSTRAINT "FK_STORY_IMAGES_STORY_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" DROP COLUMN "imageUpdatedAt"`,
    );
    await queryRunner.query(`DROP TABLE "story_settings"`);
    await queryRunner.query(`DROP TABLE "story_images"`);
  }
}

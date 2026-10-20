import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStoryMethodologyAndAltText1792136000000 implements MigrationInterface {
  name = 'AddStoryMethodologyAndAltText1792136000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stories" ADD "methodology" text NOT NULL DEFAULT ''`,
    );
    await queryRunner.query(
      `ALTER TABLE "stories" ADD "imageAltText" text NOT NULL DEFAULT ''`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "stories" DROP COLUMN "imageAltText"`);
    await queryRunner.query(`ALTER TABLE "stories" DROP COLUMN "methodology"`);
  }
}

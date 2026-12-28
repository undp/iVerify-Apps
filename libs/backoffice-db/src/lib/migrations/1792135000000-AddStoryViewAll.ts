import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStoryViewAll1792135000000 implements MigrationInterface {
  name = 'AddStoryViewAll1792135000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Until now everyone who could see stories saw all of them; keep it that way until an admin takes it away
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'story.view_all') WHERE 'story.view' = ANY("permissions") AND NOT 'story.view_all' = ANY("permissions")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_remove("permissions", 'story.view_all')`,
    );
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The permission to work on and review stories flagged as Sensitive (`story.handle_sensitive`). It is a permission of its
 * own, apart from the others: a role needs it together with fact-check to work on such a story and together with review to
 * review it. The roles that publish (the delivered Supervisor and Admin) get it, so they can route and handle sensitive
 * stories from the start; every other role is given it in the permission grid.
 */
export class AddSensitivePermission1792156000000 implements MigrationInterface {
  name = 'AddSensitivePermission1792156000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'story.handle_sensitive') WHERE 'story.publish' = ANY("permissions") AND NOT 'story.handle_sensitive' = ANY("permissions")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_remove("permissions", 'story.handle_sensitive')`,
    );
  }
}

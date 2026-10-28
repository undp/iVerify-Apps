import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSavedFilters1792150000000 implements MigrationInterface {
  name = 'AddSavedFilters1792150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "saved_filters" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "scope" character varying(10) NOT NULL, "colour" character varying(7) NOT NULL, "filters" jsonb NOT NULL, "position" integer NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_SAVED_FILTERS" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "saved_filters"`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The tipline bots move to the triage service. The backoffice keeps a switch per channel instead of one pause for
 * the bot, and a place for triage to record whether the WhatsApp number answers.
 */
export class SwitchTiplineChannels1792141000000 implements MigrationInterface {
  name = 'SwitchTiplineChannels1792141000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "whatsappEnabled" boolean NOT NULL DEFAULT true`,
    );
    // A bot that was paused stays off
    await queryRunner.query(
      `UPDATE "tipline_settings" SET "whatsappEnabled" = NOT "botPaused"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "messengerEnabled" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "whatsappStatus" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "whatsappCheckedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "botPaused"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "botPaused" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `UPDATE "tipline_settings" SET "botPaused" = NOT "whatsappEnabled"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "whatsappCheckedAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "whatsappStatus"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "messengerEnabled"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "whatsappEnabled"`,
    );
  }
}

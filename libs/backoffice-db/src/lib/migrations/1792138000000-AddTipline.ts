import { MigrationInterface, QueryRunner } from 'typeorm';

/** The texts the bot starts with, in English; admins change them and add other languages in Configurations. */
const MESSAGES: [string, string][] = [
  [
    'welcome',
    'Welcome to the iVerify tipline. Send us a claim you would like fact-checked.',
  ],
  ['menu_prompt', 'What would you like to do?'],
  ['menu_button', 'Options'],
  [
    'claim_prompt',
    'Please send the claim now: a text, a link, a photo, a video or a voice message.',
  ],
  [
    'acknowledgement',
    'Thank you. We have received your claim and our fact-checkers will look at it.',
  ],
  [
    'inactive',
    'The tipline is not receiving claims at the moment. Please try again later.',
  ],
];

export class AddTipline1792138000000 implements MigrationInterface {
  name = 'AddTipline1792138000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "tipline_settings" ("id" integer NOT NULL, "botPaused" boolean NOT NULL DEFAULT false, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_TIPLINE_SETTINGS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "tipline_menu_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "position" integer NOT NULL, "kind" character varying(20) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_TIPLINE_MENU_ITEMS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "tipline_messages" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "key" character varying(40) NOT NULL, CONSTRAINT "UQ_TIPLINE_MESSAGES_KEY" UNIQUE ("key"), CONSTRAINT "PK_TIPLINE_MESSAGES" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "tipline_conversations" ("userKey" character varying(64) NOT NULL, "state" character varying(20) NOT NULL DEFAULT 'idle', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_TIPLINE_CONVERSATIONS" PRIMARY KEY ("userKey"))`,
    );
    await queryRunner.query(
      `INSERT INTO "tipline_settings" ("id", "botPaused") VALUES (1, false)`,
    );

    const [english] = await queryRunner.query(
      `SELECT "id" FROM "languages" WHERE "code" = 'en'`,
    );
    const insertText = async (
      entityType: string,
      entityId: string,
      field: string,
      value: string,
    ) => {
      await queryRunner.query(
        `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, $2, $3, $4, $5)`,
        [english.id, entityType, entityId, field, value],
      );
    };
    for (const [key, text] of MESSAGES) {
      const [row] = await queryRunner.query(
        `INSERT INTO "tipline_messages" ("key") VALUES ($1) RETURNING "id"`,
        [key],
      );
      await insertText('tipline_message', row.id, 'text', text);
    }
    const menu: [string, string, string | null][] = [
      ['submit_claim', 'Submit a claim', null],
      [
        'reply',
        'About this tipline',
        'This tipline is run by iVerify fact-checkers. Send us a claim you have seen and we will check it. Your phone number is not kept with it.',
      ],
    ];
    for (const [index, [kind, label, reply]] of menu.entries()) {
      const [row] = await queryRunner.query(
        `INSERT INTO "tipline_menu_items" ("position", "kind") VALUES ($1, $2) RETURNING "id"`,
        [index + 1, kind],
      );
      await insertText('tipline_menu_item', row.id, 'label', label);
      if (reply) await insertText('tipline_menu_item', row.id, 'reply', reply);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "translations" WHERE "entityType" IN ('tipline_message', 'tipline_menu_item')`,
    );
    await queryRunner.query(`DROP TABLE "tipline_conversations"`);
    await queryRunner.query(`DROP TABLE "tipline_messages"`);
    await queryRunner.query(`DROP TABLE "tipline_menu_items"`);
    await queryRunner.query(`DROP TABLE "tipline_settings"`);
  }
}

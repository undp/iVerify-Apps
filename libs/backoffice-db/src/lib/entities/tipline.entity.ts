import type { TiplineChannelStatus } from '../tipline-rules';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * The one row of tipline settings (Settings > Configurations > Tipline); its id is always 1. The bots run in the
 * triage service, which reads this row (and the menu and messages) and writes the status columns.
 */
export const TIPLINE_SETTINGS_ID = 1;

@Entity({ name: 'tipline_settings' })
export class TiplineSettings {
  @PrimaryColumn({ type: 'int' })
  id: number;

  /** While false the WhatsApp bot answers every message with the "inactive" text and takes no claims */
  @Column({ type: 'boolean', default: true })
  whatsappEnabled: boolean;

  /** The same for the Messenger bot */
  @Column({ type: 'boolean', default: false })
  messengerEnabled: boolean;

  /** What triage last found out about the WhatsApp number (a TiplineChannelStatus), null until it has checked */
  @Column({ type: 'jsonb', nullable: true })
  whatsappStatus: TiplineChannelStatus | null;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappCheckedAt: Date | null;

  /** What triage last found out about the Messenger Page, the same way */
  @Column({ type: 'jsonb', nullable: true })
  messengerStatus: TiplineChannelStatus | null;

  @Column({ type: 'timestamptz', nullable: true })
  messengerCheckedAt: Date | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

export const MENU_ITEM_KINDS = ['submit_claim', 'reply'] as const;
export type MenuItemKind = (typeof MENU_ITEM_KINDS)[number];

/** One option of the menu the bot offers. Its label (and its reply, for a `reply` option) are translations. */
@Entity({ name: 'tipline_menu_items' })
export class TiplineMenuItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Where it comes in the menu, starting at 1 */
  @Column({ type: 'int' })
  position: number;

  /** submit_claim asks for a claim; reply answers with a fixed text */
  @Column({ type: 'varchar', length: 20 })
  kind: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

/** The messages the bot sends. There is one row per `key`, made when the system is set up; their text is a translation. */
export const MESSAGE_KEYS = [
  'welcome',
  'menu_prompt',
  'menu_button',
  'claim_prompt',
  'acknowledgement',
  'inactive',
] as const;
export type MessageKey = (typeof MESSAGE_KEYS)[number];

@Entity({ name: 'tipline_messages' })
export class TiplineMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  key: string;
}

/**
 * Where a person is in the conversation with the bot. People are known by a hash of their WhatsApp number, so no
 * phone number is kept here.
 */
@Entity({ name: 'tipline_conversations' })
export class TiplineConversation {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  userKey: string;

  /** idle, or awaiting_claim after "Submit a claim" was chosen */
  @Column({ type: 'varchar', length: 20, default: 'idle' })
  state: string;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

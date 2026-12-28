import { Column, Entity, PrimaryColumn } from 'typeorm';

/** The one row of story settings (Settings > Configurations > Stories); its id is always 1. */
export const STORY_SETTINGS_ID = 1;

@Entity({ name: 'story_settings' })
export class StorySettings {
  @PrimaryColumn({ type: 'int' })
  id: number;

  /**
   * The thumbnail used for a story that has no picture is a file in storage, always under the same
   * name; it can be replaced but never removed. This is what is known about it.
   */
  @Column({ type: 'varchar', length: 50 })
  thumbnailMimeType: string;

  @Column({ type: 'timestamptz' })
  thumbnailUpdatedAt: Date;

  /** The shape story pictures and the thumbnail are cropped to (width : height) */
  @Column({ type: 'int', default: 16 })
  aspectWidth: number;

  @Column({ type: 'int', default: 9 })
  aspectHeight: number;
}

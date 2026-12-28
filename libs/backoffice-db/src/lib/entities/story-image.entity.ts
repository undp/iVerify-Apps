import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { Story } from './story.entity';

/**
 * What is known about the picture of a story. The picture itself is a file in storage, under a name
 * made from the story's ID; this row says what it is. A story without a row is published with the
 * default thumbnail.
 */
@Entity({ name: 'story_images' })
export class StoryImage {
  @PrimaryColumn({ type: 'uuid' })
  storyId: string;

  @OneToOne(() => Story, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'storyId' })
  story?: Story;

  @Column({ type: 'varchar', length: 50 })
  mimeType: string;

  @Column({ type: 'int' })
  width: number;

  @Column({ type: 'int' })
  height: number;

  @Column({ type: 'timestamptz' })
  updatedAt: Date;
}

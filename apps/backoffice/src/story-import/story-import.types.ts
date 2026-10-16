import {
  Field,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { StoryImportOutcome, StoryImportResult } from './story-import.service';

/** The most stories one request can carry. */
export const MAX_IMPORT_BATCH = 100;

registerEnumType(StoryImportOutcome, {
  name: 'StoryImportOutcome',
  description:
    'CREATED: the story was added. WOULD_CREATE: it would be (a dry run). DUPLICATE: a story with that check ID is already here, so nothing was done. FAILED: it could not be imported, see the message.',
});

/**
 * One story from Meedan Check. The checks that decide whether it can be imported are made story by
 * story, so one that cannot be imported is reported and does not stop the others.
 */
@InputType()
export class ImportStoryInput {
  @Field(() => Int, {
    description: 'The ID Meedan Check gave the item: what makes it unique here',
  })
  @IsInt()
  checkId: number;

  @Field(() => Date, { description: 'When the item was created in Meedan' })
  @Type(() => Date)
  @IsDate()
  createdAt: Date;

  @Field({ description: 'The story title' })
  @IsString()
  title: string;

  @Field({ nullable: true, description: 'The claim as it was submitted' })
  @IsOptional()
  @IsString()
  description?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  claim?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  subtitle?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  ratingJustification?: string;

  @Field({ nullable: true, description: 'Markdown' })
  @IsOptional()
  @IsString()
  evidenceAndReferences?: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @Field({
    nullable: true,
    description:
      'The name of a verdict, in English or in the language of the site. An unknown name is reported as a warning and the story is imported without a verdict',
  })
  @IsOptional()
  @IsString()
  verdict?: string;

  @Field({
    nullable: true,
    description:
      'The name of a category, matched like the verdict. An unknown name is a warning',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @Field({
    description:
      'The status to import the story in: pending, in_progress, ready_for_review, final_approval, published or unpublished',
  })
  @IsString()
  status: string;

  @Field({
    nullable: true,
    description:
      'The email of the user the story is assigned to. A user that is not here is a warning',
  })
  @IsOptional()
  @IsString()
  assigneeEmail?: string;

  @Field({
    nullable: true,
    description:
      'Where the picture of the story can be fetched from (the image of its report). Used when importImages is true',
  })
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @Field({
    nullable: true,
    description:
      'The status the item had in Meedan, kept in the audit log so the mapping can be checked afterwards',
  })
  @IsOptional()
  @IsString()
  sourceStatus?: string;
}

@InputType()
export class ImportStoriesInput {
  @Field(() => [ImportStoryInput])
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_BATCH)
  @ValidateNested({ each: true })
  @Type(() => ImportStoryInput)
  items: ImportStoryInput[];

  @Field({
    defaultValue: false,
    description:
      'Check everything and say what would happen, without adding anything',
  })
  @IsOptional()
  @IsBoolean()
  dryRun: boolean;

  @Field({
    defaultValue: false,
    description:
      'Fetch the pictures from their addresses and keep them as the pictures of the stories. A picture that cannot be fetched is a warning, not a failure. In a dry run they are fetched and checked but not kept',
  })
  @IsOptional()
  @IsBoolean()
  importImages: boolean;
}

@ObjectType('StoryImportResult')
export class StoryImportResultType {
  @Field(() => Int)
  checkId: number;

  @Field(() => StoryImportOutcome)
  outcome: StoryImportOutcome;

  @Field(() => String, {
    nullable: true,
    description:
      'The Story ID the story has here: the new one, or the one that already had this check ID',
  })
  storyId: string | null;

  @Field(() => String, { nullable: true })
  message: string | null;

  @Field(() => [String], {
    description:
      'Things that were left out or could not be matched, though the story was imported',
  })
  warnings: string[];
}

export const toResultType = (
  result: StoryImportResult,
): StoryImportResultType => ({ ...result }) as StoryImportResultType;

import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { SavedFilterScope } from '@iverify/backoffice-db';
import { SAVED_FILTER_LIMITS, SavedFilterView } from '../saved-filters.service';

export enum SavedFilterScopeEnum {
  INTAKE = 'intake',
  STORY = 'story',
}
registerEnumType(SavedFilterScopeEnum, {
  name: 'SavedFilterScope',
  description: 'The list a saved filter belongs to: Intake or Stories',
});

@ObjectType('SavedFilterValue')
export class SavedFilterValueType {
  @Field({
    description:
      'The filter, as the list writes it in its address (status, channel, period ...)',
  })
  key: string;

  @Field()
  value: string;
}

@ObjectType('SavedFilterTranslation')
export class SavedFilterTranslationType {
  @Field()
  languageCode: string;

  @Field({
    description:
      'The name in this language, or the one inherited from its base language',
  })
  name: string;

  @Field({
    description:
      "True when this language has not written the name and uses its base language's",
  })
  nameInherited: boolean;
}

@ObjectType('SavedFilter')
export class SavedFilterType {
  @Field(() => ID)
  id: string;

  @Field(() => SavedFilterScopeEnum)
  scope: SavedFilterScope;

  @Field({ description: 'Hex colour such as #2e7d32' })
  colour: string;

  @Field(() => Int, {
    description: 'Where it comes in its list, starting at 1',
  })
  position: number;

  @Field({ description: 'The name in the language asked for' })
  name: string;

  @Field(() => [SavedFilterValueType], {
    description: 'What it filters by, to apply it to the list',
  })
  filters: SavedFilterValueType[];

  @Field(() => [SavedFilterTranslationType], {
    description: 'Every language, for the admin form',
  })
  translations: SavedFilterTranslationType[];
}

export const toSavedFilterType = ({
  savedFilter,
  name,
  translations,
}: SavedFilterView): SavedFilterType => ({
  id: savedFilter.id,
  scope: savedFilter.scope,
  colour: savedFilter.colour,
  position: savedFilter.position,
  name,
  filters: Object.entries(savedFilter.filters).map(([key, value]) => ({
    key,
    value,
  })),
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    name: language.texts.name,
    nameInherited: language.inherited.name,
  })),
});

@InputType()
export class SavedFilterValueInput {
  @Field()
  @IsString()
  @MaxLength(30)
  key: string;

  @Field()
  @IsString()
  @MaxLength(SAVED_FILTER_LIMITS.value)
  value: string;
}

@InputType()
export class SavedFilterTextsInput {
  @Field()
  @IsString()
  @MaxLength(35)
  languageCode: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Leave out to keep it; send null or empty to go back to the inherited text. The English name is required.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(SAVED_FILTER_LIMITS.name)
  name?: string | null;
}

@InputType()
export class CreateSavedFilterInput {
  @Field(() => SavedFilterScopeEnum)
  @IsEnum(SavedFilterScopeEnum)
  scope: SavedFilterScope;

  @Field({ description: 'Hex colour such as #2e7d32' })
  @IsString()
  @MaxLength(7)
  colour: string;

  @Field(() => [SavedFilterValueInput], {
    description: 'The filters to save; at least one has to be set',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SavedFilterValueInput)
  filters: SavedFilterValueInput[];

  @Field(() => [SavedFilterTextsInput], {
    description: 'Must include the English name',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SavedFilterTextsInput)
  translations: SavedFilterTextsInput[];
}

@InputType()
export class UpdateSavedFilterInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  colour?: string;

  @Field(() => [SavedFilterTextsInput], {
    nullable: true,
    description: 'Only the languages and fields that are sent are changed',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SavedFilterTextsInput)
  translations?: SavedFilterTextsInput[];
}

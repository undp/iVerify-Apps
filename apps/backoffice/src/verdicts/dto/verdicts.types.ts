import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { VerdictView, VERDICT_LIMITS } from '../verdicts.service';

@ObjectType('VerdictTranslation')
export class VerdictTranslationType {
  @Field()
  languageCode: string;

  @Field({
    description:
      'The name in this language, or the one inherited from its base language',
  })
  name: string;

  @Field()
  description: string;

  @Field({
    description:
      "True when this language has not written the name and uses its base language's",
  })
  nameInherited: boolean;

  @Field()
  descriptionInherited: boolean;
}

@ObjectType('Verdict')
export class VerdictType {
  @Field(() => ID)
  id: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Where the uploaded icon can be fetched (relative to the API address), or null while there is none',
  })
  iconUrl: string | null;

  @Field({ description: 'Hex colour such as #2e7d32' })
  colour: string;

  @Field(() => Int, {
    description: 'Where it comes in the list, starting at 1',
  })
  position: number;

  @Field({ description: 'The name in the language asked for' })
  name: string;

  @Field({ description: 'The description in the language asked for' })
  description: string;

  @Field(() => [VerdictTranslationType], {
    description: 'Every language, for the admin form',
  })
  translations: VerdictTranslationType[];
}

export const toVerdictType = ({
  verdict,
  iconUrl,
  name,
  description,
  translations,
}: VerdictView): VerdictType => ({
  id: verdict.id,
  iconUrl,
  colour: verdict.colour,
  position: verdict.position,
  name,
  description,
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    name: language.texts.name,
    description: language.texts.description,
    nameInherited: language.inherited.name,
    descriptionInherited: language.inherited.description,
  })),
});

@InputType()
export class VerdictTextsInput {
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
  @MaxLength(VERDICT_LIMITS.name)
  name?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(VERDICT_LIMITS.description)
  description?: string | null;
}

@InputType()
export class CreateVerdictInput {
  @Field({ description: 'Hex colour such as #2e7d32' })
  @IsString()
  @MaxLength(7)
  colour: string;

  @Field(() => [VerdictTextsInput], {
    description: 'Must include the English name',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => VerdictTextsInput)
  translations: VerdictTextsInput[];
}

@InputType()
export class UpdateVerdictInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  colour?: string;

  @Field(() => [VerdictTextsInput], {
    nullable: true,
    description: 'Only the languages and fields that are sent are changed',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VerdictTextsInput)
  translations?: VerdictTextsInput[];
}

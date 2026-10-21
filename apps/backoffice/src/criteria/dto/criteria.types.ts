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
import { CriterionKind } from '../../database/entities/criterion.entity';
import { CRITERION_LIMITS, CriterionView } from '../criteria.service';

export enum CriterionKindEnum {
  INTAKE = 'intake',
  REVIEW = 'review',
  FINAL = 'final',
}
registerEnumType(CriterionKindEnum, {
  name: 'CriterionKind',
  description:
    'INTAKE is the checklist shown when an intake is admitted; REVIEW is the editorial review checklist; FINAL is the final quality check before publishing',
});

@ObjectType('CriterionTranslation')
export class CriterionTranslationType {
  @Field()
  languageCode: string;

  @Field({
    description:
      'The text in this language, or the one inherited from its base language',
  })
  text: string;

  @Field({
    description:
      "True when this language has not written the text and uses its base language's",
  })
  inherited: boolean;
}

@ObjectType('Criterion')
export class CriterionType {
  @Field(() => ID)
  id: string;

  @Field(() => CriterionKindEnum)
  kind: CriterionKind;

  @Field(() => Int, {
    description: 'Where it comes in its checklist, starting at 1',
  })
  position: number;

  @Field({ description: 'The text in the language asked for' })
  text: string;

  @Field(() => [CriterionTranslationType], {
    description: 'Every language, for the admin form',
  })
  translations: CriterionTranslationType[];
}

export const toCriterionType = ({
  criterion,
  text,
  translations,
}: CriterionView): CriterionType => ({
  id: criterion.id,
  kind: criterion.kind,
  position: criterion.position,
  text,
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    text: language.texts.text,
    inherited: language.inherited.text,
  })),
});

@InputType()
export class CriterionTextInput {
  @Field()
  @IsString()
  @MaxLength(35)
  languageCode: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Leave out to keep it; send null or empty to go back to the inherited text. The English text is required.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(CRITERION_LIMITS.text)
  text?: string | null;
}

@InputType()
export class CreateCriterionInput {
  @Field(() => CriterionKindEnum)
  @IsEnum(CriterionKindEnum)
  kind: CriterionKind;

  @Field(() => [CriterionTextInput], {
    description: 'Must include the English text',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CriterionTextInput)
  translations: CriterionTextInput[];
}

@InputType()
export class UpdateCriterionInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => [CriterionTextInput])
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CriterionTextInput)
  translations: CriterionTextInput[];
}

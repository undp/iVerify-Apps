import { Field, ID, InputType, ObjectType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Language } from '../../database/entities/language.entity';
import { MAX_LANGUAGE_NAME_LENGTH } from '../languages.service';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

@ObjectType('Language')
export class LanguageType {
  @Field(() => ID)
  id: string;

  @Field({ description: 'Lower case, for example en, fr or pt-cv' })
  code: string;

  @Field({ description: 'How the language is called, in its own words' })
  name: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The code of the language whose texts it uses until a text is edited. English has none.',
  })
  baseLanguageCode: string | null;

  @Field({
    description:
      'English, French and Spanish are delivered with the system and cannot be changed or removed',
  })
  isBuiltIn: boolean;

  @Field({
    description:
      'The language new users and the website start in; there is always exactly one',
  })
  isDefault: boolean;
}

/** The languages with their base language's code filled in. */
export const toLanguageTypes = (languages: Language[]): LanguageType[] => {
  const codes = new Map(
    languages.map((language) => [language.id, language.code]),
  );
  return languages.map((language) => ({
    id: language.id,
    code: language.code,
    name: language.name,
    baseLanguageCode: language.baseLanguageId
      ? (codes.get(language.baseLanguageId) ?? null)
      : null,
    isBuiltIn: language.isBuiltIn,
    isDefault: language.isDefault,
  }));
};

@InputType()
export class CreateLanguageInput {
  @Field({
    description:
      'For example pt-cv: 2 or 3 letters, optionally followed by parts of letters or digits',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(35)
  code: string;

  @Field()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(MAX_LANGUAGE_NAME_LENGTH)
  name: string;

  @Field(() => ID, {
    description: 'The language it takes every text from until a text is edited',
  })
  @IsUUID()
  baseLanguageId: string;
}

@InputType()
export class UpdateLanguageInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(MAX_LANGUAGE_NAME_LENGTH)
  name?: string;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  baseLanguageId?: string;
}

import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PERMISSIONS } from '../../common/permissions';
import { ROLE_LIMITS, RoleWithUserCount } from '../role-management.service';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const PERMISSION_NAMES: readonly string[] = PERMISSIONS;

@ObjectType('RoleTranslation')
export class RoleTranslationType {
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

@InputType()
export class RoleTextInput {
  @Field()
  @IsString()
  @MaxLength(35)
  languageCode: string;

  @Field(() => String, {
    nullable: true,
    description:
      "Leave out to keep it; send null or empty to go back to the inherited text. English is the role's own name.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(ROLE_LIMITS.name)
  name?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(ROLE_LIMITS.description)
  description?: string | null;
}

@ObjectType('Role')
export class RoleType {
  @Field(() => ID)
  id: string;

  @Field({
    description:
      'A fixed identifier in capitals, such as FACT_CHECKER; it cannot be changed',
  })
  key: string;

  @Field({ description: 'The name in the language asked for' })
  name: string;

  @Field(() => String, {
    nullable: true,
    description: 'The description in the language asked for',
  })
  description: string | null;

  @Field(() => [String])
  permissions: string[];

  @Field(() => Int, { description: 'How many users have this role' })
  userCount: number;

  @Field(() => [RoleTranslationType], {
    description: 'Every language, for the admin form',
  })
  translations: RoleTranslationType[];
}

export const toRoleType = ({
  role,
  userCount,
  name,
  description,
  translations,
}: RoleWithUserCount): RoleType => ({
  id: role.id,
  key: role.key,
  name,
  description,
  permissions: role.permissions,
  userCount,
  translations: translations.map((language) => ({
    languageCode: language.languageCode,
    name: language.texts.name ?? '',
    description: language.texts.description ?? '',
    nameInherited: language.inherited.name ?? false,
    descriptionInherited: language.inherited.description ?? false,
  })),
});

@ObjectType('Permission')
export class PermissionType {
  @Field({ description: 'The name roles refer to, for example story.edit' })
  name: string;

  @Field({
    description: 'The part before the dot, for grouping columns in the grid',
  })
  group: string;

  @Field()
  description: string;
}

@InputType()
export class CreateRoleInput {
  @Field({
    description:
      'Capital letters, digits and underscores, starting with a letter; it cannot be changed later',
  })
  @Transform(trim)
  @Matches(/^[A-Z][A-Z0-9_]*$/, {
    message:
      'key must be capital letters, digits and underscores, starting with a letter',
  })
  @MaxLength(50)
  key: string;

  @Field()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(255)
  description?: string | null;

  @Field(() => [String])
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSION_NAMES, { each: true })
  permissions: string[];

  @Field(() => [RoleTextInput], {
    nullable: true,
    description: 'The name and description in other languages',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleTextInput)
  translations?: RoleTextInput[];
}

@InputType()
export class UpdateRoleInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @Field(() => String, {
    nullable: true,
    description: 'Send null to clear the description',
  })
  @IsOptional()
  @MaxLength(255)
  description?: string | null;

  @Field(() => [String], {
    nullable: true,
    description:
      'The complete list of permissions the role should have afterwards',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSION_NAMES, { each: true })
  permissions?: string[];

  @Field(() => [RoleTextInput], {
    nullable: true,
    description:
      'The name and description in other languages; only the languages and fields that are sent are changed',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoleTextInput)
  translations?: RoleTextInput[];
}

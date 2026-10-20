import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PERMISSIONS } from '../../common/permissions';
import { RoleWithUserCount } from '../role-management.service';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const PERMISSION_NAMES: readonly string[] = PERMISSIONS;

@ObjectType('Role')
export class RoleType {
  @Field(() => ID)
  id: string;

  @Field({
    description:
      'A fixed identifier in capitals, such as FACT_CHECKER; it cannot be changed',
  })
  key: string;

  @Field()
  name: string;

  @Field(() => String, { nullable: true })
  description: string | null;

  @Field(() => [String])
  permissions: string[];

  @Field(() => Int, { description: 'How many users have this role' })
  userCount: number;
}

export const toRoleType = ({
  role,
  userCount,
}: RoleWithUserCount): RoleType => ({
  id: role.id,
  key: role.key,
  name: role.name,
  description: role.description,
  permissions: role.permissions,
  userCount,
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
}

import { Field, ID, InputType, ObjectType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { User } from '../../database/entities/user.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

@ObjectType('User')
export class UserType {
  @Field(() => ID)
  id: string;

  @Field()
  email: string;

  @Field()
  name: string;

  @Field(() => ID)
  roleId: string;

  @Field()
  roleName: string;

  @Field()
  isActive: boolean;

  @Field({
    description:
      'True while the user still has a temporary password to replace',
  })
  mustChangePassword: boolean;

  @Field(() => Date, { nullable: true })
  lastLoginAt: Date | null;

  @Field()
  createdAt: Date;
}

export const toUserType = (user: User): UserType => ({
  id: user.id,
  email: user.email,
  name: user.name,
  roleId: user.roleId,
  roleName: user.role.name,
  isActive: user.isActive,
  mustChangePassword: user.mustChangePassword,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
});

@ObjectType('UserWithTemporaryPassword')
export class UserWithTemporaryPasswordType {
  @Field(() => UserType)
  user: UserType;

  @Field({
    description:
      'Shown this once, for the admin to pass on. It is not stored and cannot be read again.',
  })
  temporaryPassword: string;
}

@InputType()
export class CreateUserInput {
  @Field()
  @Transform(trim)
  @IsEmail()
  @MaxLength(320)
  email: string;

  @Field()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @Field(() => ID)
  @IsUUID()
  roleId: string;
}

@InputType()
export class UpdateUserInput {
  @Field(() => ID)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

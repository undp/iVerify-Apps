import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '../../auth/dto/auth.types';
import { User } from '@iverify/backoffice-db';
import { avatarUrlOf } from '../avatar';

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

  @Field(() => String, {
    nullable: true,
    description: "Where the person's picture is read; null when they have none",
  })
  avatarUrl?: string | null;

  @Field(() => Date, { nullable: true })
  lastLoginAt: Date | null;

  @Field()
  createdAt: Date;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the password was last set, which for an invited user is when the invitation was made',
  })
  passwordChangedAt: Date | null;

  @Field(() => Int, {
    description:
      'Stories assigned to this user that are not archived or published yet',
  })
  openStories?: number;
}

export const toUserType = (user: User): UserType => ({
  id: user.id,
  email: user.email,
  name: user.name,
  roleId: user.roleId,
  roleName: user.role.name,
  isActive: user.isActive,
  avatarUrl: avatarUrlOf(user),
  mustChangePassword: user.mustChangePassword,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  passwordChangedAt: user.passwordChangedAt ?? null,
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

  @Field(() => String, {
    nullable: true,
    description:
      'The temporary password to hand over; one is made when it is left out',
  })
  @IsOptional()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  temporaryPassword?: string;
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

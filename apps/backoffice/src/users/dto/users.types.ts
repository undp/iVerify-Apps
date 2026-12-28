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

  @Field(() => Date, {
    nullable: true,
    description:
      'When the link they were sent expires, while they have not used it; null once they have or when none was sent',
  })
  invitationExpiresAt?: Date | null;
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

@ObjectType('UserInvitation')
export class UserInvitationType {
  @Field(() => UserType)
  user: UserType;

  @Field({
    description:
      'invite for a new user (or one who has never signed in), reset for a person whose password was reset',
  })
  purpose: string;

  @Field({ description: 'When the link in the email stops working' })
  expiresAt: Date;

  @Field({
    description:
      'Whether the email with the link went out. It does not when email is not set up, or the mail server refused it.',
  })
  emailSent: boolean;

  @Field(() => String, {
    nullable: true,
    description:
      'Only when no email went out: the link, to pass on to the person. It is shown this once and is not stored.',
  })
  link: string | null;
}

@ObjectType('UpdatedUser')
export class UpdatedUserType {
  @Field(() => UserType)
  user: UserType;

  @Field(() => UserInvitationType, {
    nullable: true,
    description:
      'Only when the email changed while the person was waiting for a link: the new link that was made and sent to the new address, with the old ones withdrawn',
  })
  invitation: UserInvitationType | null;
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

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

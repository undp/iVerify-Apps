import {
  Field,
  InputType,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

@InputType()
export class LoginInput {
  @Field()
  @IsEmail()
  @MaxLength(320)
  email: string;

  @Field()
  @IsNotEmpty()
  @MaxLength(1024)
  password: string;
}

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

@InputType()
export class ChangePasswordInput {
  @Field()
  @IsNotEmpty()
  @MaxLength(1024)
  currentPassword: string;

  @Field()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword: string;
}

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

@InputType()
export class UpdateMyProfileInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @Field(() => String, {
    nullable: true,
    description: 'A language code such as fr; send null to follow the default',
  })
  @IsOptional()
  @Matches(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, {
    message: 'language must be a language code such as fr or pt-BR',
  })
  language?: string | null;
}

@ObjectType('AuthUser')
export class AuthUserType {
  @Field()
  id: string;

  @Field()
  email: string;

  @Field()
  name: string;

  @Field()
  roleId: string;

  @Field()
  roleName: string;

  @Field(() => String, { nullable: true })
  roleDescription: string | null;

  @Field(() => [String])
  permissions: string[];

  @Field(() => Date, { description: 'Member since: when the account was made' })
  createdAt: Date;

  @Field(() => Date, {
    nullable: true,
    description: 'When the password was last set; null if it never was',
  })
  passwordChangedAt: Date | null;

  @Field(() => String, {
    nullable: true,
    description:
      'The language code the interface opens in; null follows the default',
  })
  language: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Where the person's picture is read (relative to the API address); null when they have none",
  })
  avatarUrl?: string | null;

  @Field()
  mustChangePassword: boolean;
}

export enum InvitationStateEnum {
  VALID = 'valid',
  EXPIRED = 'expired',
  USED = 'used',
  UNKNOWN = 'unknown',
}
registerEnumType(InvitationStateEnum, {
  name: 'InvitationState',
  description: 'Whether the link in an invitation can still be used',
});

@ObjectType('InvitationInfo')
export class InvitationInfoType {
  @Field(() => InvitationStateEnum)
  state: InvitationStateEnum;

  @Field(() => String, {
    nullable: true,
    description:
      'invite for a new user, reset for a new password; only for a link that can be used',
  })
  purpose: string | null;

  @Field(() => String, { nullable: true })
  name: string | null;

  @Field(() => String, { nullable: true })
  email: string | null;

  @Field(() => Date, { nullable: true })
  expiresAt: Date | null;
}

@InputType()
export class AcceptInvitationInput {
  @Field({ description: 'The secret in the link' })
  @IsNotEmpty()
  @MaxLength(200)
  token: string;

  @Field({ description: 'The password the person chooses' })
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}

@ObjectType('AuthPayload')
export class AuthPayloadType {
  @Field()
  accessToken: string;

  @Field()
  refreshToken: string;

  @Field(() => AuthUserType)
  user: AuthUserType;
}

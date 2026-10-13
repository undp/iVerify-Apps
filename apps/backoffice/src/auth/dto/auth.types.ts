import { Field, InputType, ObjectType } from '@nestjs/graphql';
import { IsEmail, IsNotEmpty, MaxLength } from 'class-validator';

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

  @Field(() => [String])
  permissions: string[];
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

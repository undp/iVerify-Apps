import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { IsDate, IsOptional, IsString, MaxLength } from 'class-validator';
import { JsonScalar } from '../../common/json.scalar';
import { AuditEvent } from '../../database/entities/audit-event.entity';
import { SecurityEvent } from '../../database/entities/security-event.entity';

@ObjectType('AuditEvent')
export class AuditEventType {
  @Field(() => ID)
  id: string;

  @Field()
  occurredAt: Date;

  @Field(() => ID, {
    nullable: true,
    description: 'Empty when the system made the change',
  })
  actorId: string | null;

  @Field(() => String, {
    nullable: true,
    description: "The actor's name when it happened",
  })
  actorName: string | null;

  @Field(() => String, {
    nullable: true,
    description: "The actor's email when it happened",
  })
  actorEmail: string | null;

  @Field({ description: 'noun.verb, for example user.created' })
  action: string;

  @Field()
  entityType: string;

  @Field()
  entityId: string;

  @Field(() => String, { nullable: true })
  reason: string | null;

  @Field(() => JsonScalar, {
    nullable: true,
    description: 'What changed, for example {"name": ["Old", "New"]}',
  })
  changes: unknown;

  @Field(() => String, { nullable: true })
  ip: string | null;
}

export const toAuditEventType = (event: AuditEvent): AuditEventType => ({
  ...event,
});

@ObjectType('AuditEventPage')
export class AuditEventPageType {
  @Field(() => [AuditEventType])
  items: AuditEventType[];

  @Field(() => Int, { description: 'How many events match in all' })
  total: number;
}

@InputType()
export class AuditEventFilter {
  @Field(() => String, {
    nullable: true,
    description: 'user, role, story, ...',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  entityType?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityId?: string;

  @Field(() => ID, {
    nullable: true,
    description: 'Only changes made by this user',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  actorId?: string;

  @Field(() => String, {
    nullable: true,
    description:
      'An exact action such as user.created, or a prefix ending in a dot such as "user." for all of them',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @Field(() => Date, { nullable: true })
  @IsOptional()
  @IsDate()
  from?: Date;

  @Field(() => Date, { nullable: true })
  @IsOptional()
  @IsDate()
  to?: Date;
}

@ObjectType('SecurityEvent')
export class SecurityEventType {
  @Field(() => ID)
  id: string;

  @Field()
  occurredAt: Date;

  @Field({
    description:
      'login.succeeded, login.failed, login.blocked, password.changed, ...',
  })
  type: string;

  @Field(() => ID, {
    nullable: true,
    description: 'The account concerned, when there is one',
  })
  userId: string | null;

  @Field(() => String, { nullable: true })
  ip: string | null;

  @Field(() => JsonScalar, { nullable: true })
  details: unknown;
}

export const toSecurityEventType = (
  event: SecurityEvent,
): SecurityEventType => ({ ...event });

@ObjectType('SecurityEventPage')
export class SecurityEventPageType {
  @Field(() => [SecurityEventType])
  items: SecurityEventType[];

  @Field(() => Int)
  total: number;
}

@InputType()
export class SecurityEventFilter {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  type?: string;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  ip?: string;

  @Field(() => Date, { nullable: true })
  @IsOptional()
  @IsDate()
  from?: Date;

  @Field(() => Date, { nullable: true })
  @IsOptional()
  @IsDate()
  to?: Date;
}

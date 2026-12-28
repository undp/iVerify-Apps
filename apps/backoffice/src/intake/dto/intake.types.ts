import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Intake, INTAKE_LIMITS } from '@iverify/backoffice-db';

export enum IntakeStateEnum {
  NEW = 'new',
  ADMITTED = 'admitted',
  REJECTED = 'rejected',
}
registerEnumType(IntakeStateEnum, {
  name: 'IntakeState',
  description:
    'NEW intakes wait for a decision; REJECTED ones are the Rejected Forms',
});

@ObjectType('Intake')
export class IntakeType {
  @Field(() => ID)
  id: string;

  @Field({ description: 'The readable ID, such as INTAKE-2026-0412' })
  intakeId: string;

  @Field({ description: 'website, radio, whatsapp, messenger, ...' })
  channel: string;

  @Field(() => String, { nullable: true })
  title: string | null;

  @Field({ description: 'The text that came with the submission' })
  description: string;

  @Field(() => String, { nullable: true })
  url: string | null;

  @Field({
    description:
      'The title to pre-fill when admitting: the title sent with it, or [TEMP] and the start of the text',
  })
  suggestedTitle: string;

  @Field(() => [String], { description: 'Addresses of attached files' })
  attachmentUrls: string[];

  @Field(() => String, {
    nullable: true,
    description:
      'Who sent it. Null unless the caller holds intake.view_contact',
  })
  senderEmail: string | null;

  @Field()
  receivedAt: Date;

  @Field(() => IntakeStateEnum)
  state: IntakeStateEnum;

  @Field(() => Date, { nullable: true })
  decidedAt: Date | null;

  @Field(() => String, { nullable: true })
  decidedByName: string | null;

  @Field(() => String, { nullable: true })
  rejectionReason: string | null;
}

const TEMP_TITLE_LENGTH = 80;

/** A title for an intake that came without one, marked [TEMP] so it is clearly to be replaced. */
export const suggestedTitle = (intake: Intake): string => {
  if (intake.title) return intake.title;
  const firstLine = intake.description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  const text = firstLine || intake.url || intake.intakeId;
  return `[TEMP] ${
    text.length > TEMP_TITLE_LENGTH
      ? `${text.slice(0, TEMP_TITLE_LENGTH - 1).trimEnd()}…`
      : text
  }`;
};

export const toIntakeType = (
  intake: Intake,
  canSeeContact: boolean,
): IntakeType => ({
  id: intake.id,
  intakeId: intake.intakeId,
  channel: intake.channel,
  title: intake.title,
  description: intake.description,
  suggestedTitle: suggestedTitle(intake),
  url: intake.url,
  attachmentUrls: intake.attachmentUrls,
  senderEmail: canSeeContact ? intake.senderEmail : null,
  receivedAt: intake.receivedAt,
  state: intake.state as IntakeStateEnum,
  decidedAt: intake.decidedAt,
  decidedByName: intake.decidedByName,
  rejectionReason: intake.rejectionReason,
});

export enum SimilarReasonEnum {
  LINK = 'link',
  FILE = 'file',
  TEXT = 'text',
}
registerEnumType(SimilarReasonEnum, {
  name: 'SimilarReason',
  description:
    'Why an intake is suggested as the same claim: it sent the same LINK, the same FILE, or a TEXT that is alike',
});

@ObjectType('SimilarIntake')
export class SimilarIntakeType {
  @Field(() => IntakeType)
  intake: IntakeType;

  @Field(() => [SimilarReasonEnum], {
    description: 'Every reason that applies, the strongest first',
  })
  reasons: SimilarReasonEnum[];
}

@ObjectType('IntakePage')
export class IntakePageType {
  @Field(() => [IntakeType])
  items: IntakeType[];

  @Field(() => Int, { description: 'How many intakes match in all' })
  total: number;
}

@InputType()
export class IntakeFilterInput {
  @Field(() => IntakeStateEnum, { nullable: true })
  @IsOptional()
  @IsEnum(IntakeStateEnum)
  state?: IntakeStateEnum;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(INTAKE_LIMITS.channel)
  channel?: string;

  @Field(() => String, {
    nullable: true,
    description: 'Matches the Intake ID, title, text and link',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @Field(() => Date, { nullable: true, description: 'Received from' })
  @IsOptional()
  @IsDate()
  from?: Date;

  @Field(() => Date, { nullable: true, description: 'Received until' })
  @IsOptional()
  @IsDate()
  to?: Date;
}

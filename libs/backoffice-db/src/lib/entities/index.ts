import { AuditEvent } from './audit-event.entity';
import {
  IntakeChecklistResult,
  StoryReviewCheck,
} from './checklist-result.entity';
import { Category } from './category.entity';
import { SavedFilter } from './saved-filter.entity';
import { DigestRun } from './digest-run.entity';
import { Criterion } from './criterion.entity';
import { FailedAttempt } from './failed-attempt.entity';
import { IdCounter } from './id-counter.entity';
import { Intake } from './intake.entity';
import { Language } from './language.entity';
import { RefreshToken } from './refresh-token.entity';
import { Publication } from './publication.entity';
import { Role } from './role.entity';
import { SecurityEvent } from './security-event.entity';
import { Story } from './story.entity';
import { StoryImage } from './story-image.entity';
import { StorySettings } from './story-settings.entity';
import {
  TiplineConversation,
  TiplineMenuItem,
  TiplineMessage,
  TiplineSettings,
} from './tipline.entity';
import { Translation } from './translation.entity';
import { User } from './user.entity';
import { UserInvitation } from './user-invitation.entity';
import { UserNotification } from './user-notification.entity';
import { Verdict } from './verdict.entity';

/** Every entity, listed explicitly because the app is bundled with webpack. Add new ones here. */
export const ENTITIES = [
  User,
  Role,
  RefreshToken,
  FailedAttempt,
  AuditEvent,
  SecurityEvent,
  Language,
  Translation,
  Verdict,
  Criterion,
  IdCounter,
  Intake,
  Story,
  IntakeChecklistResult,
  StoryReviewCheck,
  Category,
  SavedFilter,
  Publication,
  StoryImage,
  StorySettings,
  DigestRun,
  TiplineSettings,
  TiplineMenuItem,
  TiplineMessage,
  TiplineConversation,
  UserNotification,
  UserInvitation,
];

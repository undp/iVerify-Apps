import { MigrationInterface } from 'typeorm';
import { InitialSchema1791869055142 } from './1791869055142-InitialSchema';
import { AddMustChangePassword1791872752833 } from './1791872752833-AddMustChangePassword';
import { AddFailedAttempts1791878435632 } from './1791878435632-AddFailedAttempts';
import { AddAuditLogs1791880558254 } from './1791880558254-AddAuditLogs';
import { AddConfigurationTables1791885907642 } from './1791885907642-AddConfigurationTables';
import { SeedConfigurationDefaults1791885960000 } from './1791885960000-SeedConfigurationDefaults';
import { AddIntake1791890041239 } from './1791890041239-AddIntake';
import { AddStories1791968539306 } from './1791968539306-AddStories';
import { SeedDefaultCategories1791968600000 } from './1791968600000-SeedDefaultCategories';
import { AddPublications1791977067498 } from './1791977067498-AddPublications';
import { AddStoryCheckId1792038718068 } from './1792038718068-AddStoryCheckId';
import { AddStoryImages1792044755349 } from './1792044755349-AddStoryImages';
import { AddNotifications1792046705953 } from './1792046705953-AddNotifications';
import { AddProfileFields1792133000000 } from './1792133000000-AddProfileFields';
import { AddRoleKey1792134000000 } from './1792134000000-AddRoleKey';
import { AddStoryViewAll1792135000000 } from './1792135000000-AddStoryViewAll';
import { AddStoryMethodologyAndAltText1792136000000 } from './1792136000000-AddStoryMethodologyAndAltText';
import { AddDefaultLanguage1792137000000 } from './1792137000000-AddDefaultLanguage';
import { AddTipline1792138000000 } from './1792138000000-AddTipline';
import { AddEvidenceItemsAndArchiveReason1792139000000 } from './1792139000000-AddEvidenceItemsAndArchiveReason';
import { AddFinalCheck1792140000000 } from './1792140000000-AddFinalCheck';
import { SwitchTiplineChannels1792141000000 } from './1792141000000-SwitchTiplineChannels';
import { CreateTriageRole1792142000000 } from './1792142000000-CreateTriageRole';
import { AddUserAvatarsAndNotifications1792143000000 } from './1792143000000-AddUserAvatarsAndNotifications';
import { SeedRoleTranslations1792144000000 } from './1792144000000-SeedRoleTranslations';
import { AddUserInvitations1792145000000 } from './1792145000000-AddUserInvitations';
import { AddSavedFilters1792150000000 } from './1792150000000-AddSavedFilters';
import { AddMessengerStatus1792152000000 } from './1792152000000-AddMessengerStatus';
import { SeedExampleSavedFilters1792151000000 } from './1792151000000-SeedExampleSavedFilters';
import { AddSimilarIntakeMatching1792153000000 } from './1792153000000-AddSimilarIntakeMatching';
import { AddRiskFlags1792154000000 } from './1792154000000-AddRiskFlags';
import { AddProposedVerdict1792155000000 } from './1792155000000-AddProposedVerdict';
import { AddSensitivePermission1792156000000 } from './1792156000000-AddSensitivePermission';

/** Every migration, oldest first. Add new ones to this list. */
export const MIGRATIONS: (new () => MigrationInterface)[] = [
  InitialSchema1791869055142,
  AddMustChangePassword1791872752833,
  AddFailedAttempts1791878435632,
  AddAuditLogs1791880558254,
  AddConfigurationTables1791885907642,
  SeedConfigurationDefaults1791885960000,
  AddIntake1791890041239,
  AddStories1791968539306,
  SeedDefaultCategories1791968600000,
  AddPublications1791977067498,
  AddStoryCheckId1792038718068,
  AddStoryImages1792044755349,
  AddNotifications1792046705953,
  AddProfileFields1792133000000,
  AddRoleKey1792134000000,
  AddStoryViewAll1792135000000,
  AddStoryMethodologyAndAltText1792136000000,
  AddDefaultLanguage1792137000000,
  AddTipline1792138000000,
  AddEvidenceItemsAndArchiveReason1792139000000,
  AddFinalCheck1792140000000,
  SwitchTiplineChannels1792141000000,
  CreateTriageRole1792142000000,
  AddUserAvatarsAndNotifications1792143000000,
  SeedRoleTranslations1792144000000,
  AddUserInvitations1792145000000,
  AddSavedFilters1792150000000,
  SeedExampleSavedFilters1792151000000,
  AddMessengerStatus1792152000000,
  AddSimilarIntakeMatching1792153000000,
  AddRiskFlags1792154000000,
  AddProposedVerdict1792155000000,
  AddSensitivePermission1792156000000,
];

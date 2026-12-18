import { registerEnumType } from '@nestjs/graphql';
import { STORY_FLAGS } from '@iverify/backoffice-db';

/** The flags a story can carry, as the API names them. The screens write each one in the person's language. */
export enum StoryFlagEnum {
  SENSITIVE = 'sensitive',
  MANIPULATION = 'manipulation',
}
registerEnumType(StoryFlagEnum, {
  name: 'StoryFlag',
  description:
    'SENSITIVE marks a case that needs careful handling (politics, an election, security); MANIPULATION marks signs of edited media or coordinated sharing',
});

// The enum and the list of the data layer must name the same flags
const ENUM_VALUES: string[] = Object.values(StoryFlagEnum);
if (
  ENUM_VALUES.length !== STORY_FLAGS.length ||
  !STORY_FLAGS.every((flag) => ENUM_VALUES.includes(flag))
) {
  throw new Error('StoryFlagEnum and STORY_FLAGS differ');
}

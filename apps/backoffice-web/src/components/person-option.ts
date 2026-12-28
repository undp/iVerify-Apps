import type { SelectOption } from './select';

/** A person as a profile card in a drop-down: their picture (initials while they have none), name and role. */
export const personOption = (person: {
  id: string;
  name: string;
  roleName: string;
  avatarUrl?: string | null;
}): SelectOption => ({
  value: person.id,
  label: person.name,
  description: person.roleName,
  avatar: { src: person.avatarUrl },
});

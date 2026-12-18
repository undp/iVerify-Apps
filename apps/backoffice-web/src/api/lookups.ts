import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { graphql } from '../gql';
import { withNeedles } from '../lib/verdict-needle';
import { execute } from '../graphql/execute';

/** The lists every screen needs to turn an ID into a name. They change rarely, so they are kept a while. */
const STALE = 5 * 60_000;

export const CategoriesQuery = graphql(`
  query Categories($languageCode: String) {
    categories(languageCode: $languageCode) {
      id
      name
      description
      position
    }
  }
`);

export const VerdictsQuery = graphql(`
  query Verdicts($languageCode: String) {
    verdicts(languageCode: $languageCode) {
      id
      name
      description
      colour
      iconUrl
      position
    }
  }
`);

export const AssignableUsersQuery = graphql(`
  query AssignableUsers {
    assignableUsers {
      id
      name
      roleName
      avatarUrl
    }
  }
`);

export const CriteriaQuery = graphql(`
  query Criteria($kind: CriterionKind!, $languageCode: String) {
    criteria(kind: $kind, languageCode: $languageCode) {
      id
      text
      position
      required
      flag
    }
  }
`);

/** The interface language, which is the language the API is asked to answer in. */
export const useLanguageCode = (): string => {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage ?? 'en';
};

export function useCategories() {
  const languageCode = useLanguageCode();
  return useQuery({
    queryKey: ['categories', languageCode],
    queryFn: async () =>
      (await execute(CategoriesQuery, { languageCode })).categories,
    staleTime: STALE,
  });
}

export function useVerdicts() {
  const languageCode = useLanguageCode();
  return useQuery({
    queryKey: ['verdicts', languageCode],
    queryFn: async () =>
      (await execute(VerdictsQuery, { languageCode })).verdicts,
    // Each verdict with the needle that goes with its place in the list
    select: withNeedles,
    staleTime: STALE,
  });
}

export function useAssignableUsers({
  enabled = true,
}: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['assignable-users'],
    queryFn: async () => (await execute(AssignableUsersQuery)).assignableUsers,
    staleTime: STALE,
    enabled,
  });
}

/**
 * The criteria in the project's own language, whatever the interface language is: a story records the text of each
 * ticked item as it read then, so the ticks are matched to the items by this text.
 */
export function useDefaultCriteria(kind: 'INTAKE' | 'REVIEW' | 'FINAL') {
  return useQuery({
    queryKey: ['criteria', kind, 'default'],
    queryFn: async () => (await execute(CriteriaQuery, { kind })).criteria,
    staleTime: STALE,
  });
}

export function useCriteria(kind: 'INTAKE' | 'REVIEW' | 'FINAL') {
  const languageCode = useLanguageCode();
  return useQuery({
    queryKey: ['criteria', kind, languageCode],
    queryFn: async () =>
      (await execute(CriteriaQuery, { kind, languageCode })).criteria,
    staleTime: STALE,
  });
}

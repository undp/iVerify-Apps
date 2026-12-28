import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useLanguageCode } from '../../api/lookups';
import { graphql } from '../../gql';
import type {
  AdminSavedFiltersQuery,
  SavedFilterScope,
  SavedFiltersQuery,
} from '../../gql/graphql';
import { execute } from '../../graphql/execute';

export type SavedFilterItem = SavedFiltersQuery['savedFilters'][number];
export type AdminSavedFilterItem =
  AdminSavedFiltersQuery['savedFilters'][number];
export type { SavedFilterScope };

const SavedFiltersDocument = graphql(`
  query SavedFilters($scope: SavedFilterScope, $languageCode: String) {
    savedFilters(scope: $scope, languageCode: $languageCode) {
      id
      scope
      colour
      name
      position
      filters {
        key
        value
      }
    }
  }
`);

const AdminSavedFiltersDocument = graphql(`
  query AdminSavedFilters {
    savedFilters {
      id
      scope
      colour
      name
      position
      filters {
        key
        value
      }
      translations {
        languageCode
        name
        nameInherited
      }
    }
  }
`);

const CreateSavedFilterDocument = graphql(`
  mutation CreateSavedFilter($input: CreateSavedFilterInput!) {
    createSavedFilter(input: $input) {
      id
      name
    }
  }
`);

const UpdateSavedFilterDocument = graphql(`
  mutation UpdateSavedFilter($input: UpdateSavedFilterInput!) {
    updateSavedFilter(input: $input) {
      id
      name
    }
  }
`);

const DeleteSavedFilterDocument = graphql(`
  mutation DeleteSavedFilter($id: ID!) {
    deleteSavedFilter(id: $id)
  }
`);

/** The saved filters of the Intake or the Stories list, for anyone to use; names in the interface language. */
export function useSavedFilters(
  scope: SavedFilterScope,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const languageCode = useLanguageCode();
  return useQuery({
    queryKey: ['saved-filters', scope, languageCode],
    queryFn: async () =>
      (await execute(SavedFiltersDocument, { scope, languageCode }))
        .savedFilters,
    staleTime: 60_000,
    enabled,
  });
}

/** All of them, with their names in every language, for the Configurations screen. */
export function useAdminSavedFilters() {
  return useQuery({
    queryKey: ['config', 'saved-filters'],
    queryFn: async () =>
      (await execute(AdminSavedFiltersDocument)).savedFilters,
  });
}

/** What shows saved filters (the navigation, the list screens, Configurations) reads them again after a change. */
const refresh = (queryClient: QueryClient) =>
  Promise.all(
    [['saved-filters'], ['config', 'saved-filters']].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );

export function useSavedFilterActions() {
  const queryClient = useQueryClient();
  const done = () => refresh(queryClient);
  return {
    create: useMutation({
      mutationFn: (input: {
        scope: SavedFilterScope;
        colour: string;
        filters: { key: string; value: string }[];
        translations: { languageCode: string; name?: string | null }[];
      }) => execute(CreateSavedFilterDocument, { input }),
      onSuccess: done,
    }),
    update: useMutation({
      mutationFn: (input: {
        id: string;
        colour?: string;
        translations?: { languageCode: string; name?: string | null }[];
      }) => execute(UpdateSavedFilterDocument, { input }),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => execute(DeleteSavedFilterDocument, { id }),
      onSuccess: done,
    }),
  };
}

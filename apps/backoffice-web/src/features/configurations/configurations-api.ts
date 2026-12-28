import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type {
  AdminCategoriesQuery,
  AdminCriteriaQuery,
  AdminVerdictsQuery,
  LanguagesQuery,
  StorySettingsQuery,
} from '../../gql/graphql';
import { execute } from '../../graphql/execute';
import type { StoryFlagName } from '../../lib/story-flags';

export type LanguageItem = LanguagesQuery['languages'][number];
export type VerdictItem = AdminVerdictsQuery['verdicts'][number];
export type CategoryItem = AdminCategoriesQuery['categories'][number];
export type CriterionItem = AdminCriteriaQuery['criteria'][number];
export type StorySettings = StorySettingsQuery['storySettings'];
export type CriterionKind = 'INTAKE' | 'REVIEW' | 'FINAL';
export type CriterionFlag = StoryFlagName;

/** What a text is in each language: what is written for it, or `null` to fall back to the base language's. */
export type Texts = Record<
  string,
  { name?: string | null; description?: string | null }
>;

const LanguagesDocument = graphql(`
  query Languages {
    languages {
      id
      code
      name
      baseLanguageCode
      isBuiltIn
      isDefault
    }
  }
`);

const AdminVerdictsDocument = graphql(`
  query AdminVerdicts {
    verdicts {
      id
      colour
      iconUrl
      name
      description
      position
      translations {
        languageCode
        name
        nameInherited
        description
        descriptionInherited
      }
    }
  }
`);

const AdminCategoriesDocument = graphql(`
  query AdminCategories {
    categories {
      id
      name
      description
      position
      storyCount
      translations {
        languageCode
        name
        nameInherited
        description
        descriptionInherited
      }
    }
  }
`);

const AdminCriteriaDocument = graphql(`
  query AdminCriteria($kind: CriterionKind!) {
    criteria(kind: $kind) {
      id
      kind
      text
      position
      required
      flag
      translations {
        languageCode
        text
        inherited
      }
    }
  }
`);

const StorySettingsDocument = graphql(`
  query StorySettings {
    storySettings {
      aspectWidth
      aspectHeight
      storageConfigured
      thumbnailUrl
    }
  }
`);

const CreateLanguageDocument = graphql(`
  mutation CreateLanguage($input: CreateLanguageInput!) {
    createLanguage(input: $input) {
      id
      name
    }
  }
`);
const DeleteLanguageDocument = graphql(`
  mutation DeleteLanguage($id: ID!) {
    deleteLanguage(id: $id)
  }
`);
const SetDefaultLanguageDocument = graphql(`
  mutation SetDefaultLanguage($id: ID!) {
    setDefaultLanguage(id: $id) {
      id
      name
    }
  }
`);

const CreateVerdictDocument = graphql(`
  mutation CreateVerdict($input: CreateVerdictInput!) {
    createVerdict(input: $input) {
      id
      name
    }
  }
`);
const UpdateVerdictDocument = graphql(`
  mutation UpdateVerdict($input: UpdateVerdictInput!) {
    updateVerdict(input: $input) {
      id
      name
    }
  }
`);
const DeleteVerdictDocument = graphql(`
  mutation DeleteVerdict($id: ID!) {
    deleteVerdict(id: $id)
  }
`);
const ReorderVerdictsDocument = graphql(`
  mutation ReorderVerdicts($ids: [ID!]!) {
    reorderVerdicts(ids: $ids) {
      id
    }
  }
`);

const CreateCategoryDocument = graphql(`
  mutation CreateCategory($input: CreateCategoryInput!) {
    createCategory(input: $input) {
      id
      name
    }
  }
`);
const UpdateCategoryDocument = graphql(`
  mutation UpdateCategory($input: UpdateCategoryInput!) {
    updateCategory(input: $input) {
      id
      name
    }
  }
`);
const DeleteCategoryDocument = graphql(`
  mutation DeleteCategory($id: ID!) {
    deleteCategory(id: $id)
  }
`);
const ReorderCategoriesDocument = graphql(`
  mutation ReorderCategories($ids: [ID!]!) {
    reorderCategories(ids: $ids) {
      id
    }
  }
`);

const CreateCriterionDocument = graphql(`
  mutation CreateCriterion($input: CreateCriterionInput!) {
    createCriterion(input: $input) {
      id
      text
    }
  }
`);
const UpdateCriterionDocument = graphql(`
  mutation UpdateCriterion($input: UpdateCriterionInput!) {
    updateCriterion(input: $input) {
      id
      text
    }
  }
`);
const DeleteCriterionDocument = graphql(`
  mutation DeleteCriterion($id: ID!) {
    deleteCriterion(id: $id)
  }
`);
const ReorderCriteriaDocument = graphql(`
  mutation ReorderCriteria($kind: CriterionKind!, $ids: [ID!]!) {
    reorderCriteria(kind: $kind, ids: $ids) {
      id
    }
  }
`);

const SetAspectRatioDocument = graphql(`
  mutation SetStoryAspectRatio($input: SetAspectRatioInput!) {
    setStoryAspectRatio(input: $input) {
      aspectWidth
      aspectHeight
    }
  }
`);

/** The delivered languages in the order of the design (English, French, Spanish), then the added ones by name. */
const inListOrder = <L extends { code: string; name: string }>(
  languages: L[],
) => {
  const rank = (code: string) => {
    const at = ['en', 'fr', 'es'].indexOf(code);
    return at === -1 ? 3 : at;
  };
  return [...languages].sort(
    (a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name),
  );
};

export function useLanguages() {
  return useQuery({
    queryKey: ['config', 'languages'],
    queryFn: async () =>
      inListOrder((await execute(LanguagesDocument)).languages),
  });
}

export function useAdminVerdicts() {
  return useQuery({
    queryKey: ['config', 'verdicts'],
    queryFn: async () => (await execute(AdminVerdictsDocument)).verdicts,
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ['config', 'categories'],
    queryFn: async () => (await execute(AdminCategoriesDocument)).categories,
  });
}

export function useAdminCriteria(kind: CriterionKind) {
  return useQuery({
    queryKey: ['config', 'criteria', kind],
    queryFn: async () =>
      (await execute(AdminCriteriaDocument, { kind })).criteria,
  });
}

export function useStorySettings() {
  return useQuery({
    queryKey: ['config', 'story-settings'],
    queryFn: async () => (await execute(StorySettingsDocument)).storySettings,
  });
}

/** The shape story pictures are shown and cut to: 16:9 until the settings have loaded. */
export function useStoryRatio(): { width: number; height: number } {
  const settings = useStorySettings();
  return {
    width: settings.data?.aspectWidth ?? 16,
    height: settings.data?.aspectHeight ?? 9,
  };
}

/**
 * Everything that shows a configured list somewhere else (the stories, the dialogs, the Dashboard) reads its own
 * copy, so a change here refreshes those as well.
 */
const refreshConfig = (queryClient: QueryClient) =>
  Promise.all(
    ['config', 'verdicts', 'categories', 'criteria', 'stories', 'story'].map(
      (key) => queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  );

/** Add, change, remove and reorder what Configurations holds; the dialogs say why a request was refused. */
export function useConfigActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const done = () => refreshConfig(queryClient);
  const failed = (error: unknown) => toast.error(describeError(error, t));

  return {
    /** Reads everything again, for a change that was made outside these operations (an icon) */
    refresh: done,
    createLanguage: useMutation({
      mutationFn: (input: {
        name: string;
        code: string;
        baseLanguageId: string;
      }) => execute(CreateLanguageDocument, { input }),
      onSuccess: done,
    }),
    removeLanguage: useMutation({
      mutationFn: (id: string) => execute(DeleteLanguageDocument, { id }),
      onSuccess: done,
      onError: failed,
    }),
    setDefaultLanguage: useMutation({
      mutationFn: (id: string) => execute(SetDefaultLanguageDocument, { id }),
      onSuccess: done,
      onError: failed,
    }),

    createVerdict: useMutation({
      mutationFn: (input: {
        colour: string;
        translations: {
          languageCode: string;
          name?: string | null;
          description?: string | null;
        }[];
      }) => execute(CreateVerdictDocument, { input }),
      onSuccess: done,
    }),
    updateVerdict: useMutation({
      mutationFn: (input: {
        id: string;
        colour: string;
        translations: {
          languageCode: string;
          name?: string | null;
          description?: string | null;
        }[];
      }) => execute(UpdateVerdictDocument, { input }),
      onSuccess: done,
    }),
    removeVerdict: useMutation({
      mutationFn: (id: string) => execute(DeleteVerdictDocument, { id }),
      onSuccess: done,
      onError: failed,
    }),
    reorderVerdicts: useMutation({
      mutationFn: (ids: string[]) => execute(ReorderVerdictsDocument, { ids }),
      onSettled: done,
      onError: failed,
    }),

    createCategory: useMutation({
      mutationFn: (input: {
        translations: {
          languageCode: string;
          name?: string | null;
          description?: string | null;
        }[];
      }) => execute(CreateCategoryDocument, { input }),
      onSuccess: done,
    }),
    updateCategory: useMutation({
      mutationFn: (input: {
        id: string;
        translations: {
          languageCode: string;
          name?: string | null;
          description?: string | null;
        }[];
      }) => execute(UpdateCategoryDocument, { input }),
      onSuccess: done,
    }),
    removeCategory: useMutation({
      mutationFn: (id: string) => execute(DeleteCategoryDocument, { id }),
      onSuccess: done,
      onError: failed,
    }),
    reorderCategories: useMutation({
      mutationFn: (ids: string[]) =>
        execute(ReorderCategoriesDocument, { ids }),
      onSettled: done,
      onError: failed,
    }),

    createCriterion: useMutation({
      mutationFn: (input: {
        kind: CriterionKind;
        required?: boolean;
        flag?: CriterionFlag | null;
        translations: { languageCode: string; text?: string | null }[];
      }) => execute(CreateCriterionDocument, { input }),
      onSuccess: done,
    }),
    updateCriterion: useMutation({
      mutationFn: (input: {
        id: string;
        translations: { languageCode: string; text?: string | null }[];
        required?: boolean;
        flag?: CriterionFlag | null;
      }) => execute(UpdateCriterionDocument, { input }),
      onSuccess: done,
    }),
    removeCriterion: useMutation({
      mutationFn: (id: string) => execute(DeleteCriterionDocument, { id }),
      onSuccess: done,
      onError: failed,
    }),
    reorderCriteria: useMutation({
      mutationFn: (input: { kind: CriterionKind; ids: string[] }) =>
        execute(ReorderCriteriaDocument, input),
      onSettled: done,
      onError: failed,
    }),

    setAspectRatio: useMutation({
      mutationFn: (input: { width: number; height: number }) =>
        execute(SetAspectRatioDocument, { input }),
      onSuccess: done,
    }),
  };
}

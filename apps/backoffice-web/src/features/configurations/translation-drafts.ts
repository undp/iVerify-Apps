/** A text in one language as the API gives it for the admin forms. */
export interface NamedTranslation {
  languageCode: string;
  name: string;
  nameInherited: boolean;
  description: string;
  descriptionInherited: boolean;
}

export interface NameDraft {
  name: string;
  description: string;
  /** What is written in each language but English; empty goes back to the text of its base language */
  translations: Record<string, Record<string, string>>;
}

/** The form's start: English in the main fields, and in the other languages only what was really written. */
export const nameDraftOf = (
  translations: NamedTranslation[] | undefined,
): NameDraft => {
  const english = translations?.find((item) => item.languageCode === 'en');
  return {
    name: english?.name ?? '',
    description: english?.description ?? '',
    translations: Object.fromEntries(
      (translations ?? [])
        .filter((item) => item.languageCode !== 'en')
        .map((item) => [
          item.languageCode,
          {
            name: item.nameInherited ? '' : item.name,
            description: item.descriptionInherited ? '' : item.description,
          },
        ]),
    ),
  };
};

/** What is sent to save the form: English as written, and each other language as written or `null` for "inherit". */
export const nameTranslationsOf = (
  draft: NameDraft,
  languages: { code: string }[],
) => [
  {
    languageCode: 'en',
    name: draft.name.trim(),
    description: draft.description.trim(),
  },
  ...languages.map((language) => ({
    languageCode: language.code,
    name: draft.translations[language.code]?.name?.trim() || null,
    description: draft.translations[language.code]?.description?.trim() || null,
  })),
];

/**
 * The names the old services gave to the tasks and statuses of a Meedan workspace, by language (taken from
 * `TasksLabels` of the old shared library, which is no longer in this repository). A workspace names its tasks
 * in its own language ("Veracidad del Contenido", "Categoría"), so to find a story's rating justification, evidence
 * and category the importer needs to know which language the workspace was set up in.
 */
export type LabelKey =
  | 'rating_justification'
  | 'evidences_and_references'
  | 'meedan_category'
  | 'email_address'
  | 'status_unstarted'
  | 'status_in_progress';

const LABELS: Record<string, Partial<Record<LabelKey, string>>> = {
  en: {
    rating_justification: 'Rating Justification',
    evidences_and_references: 'Evidence and References',
    meedan_category: 'Category',
    email_address: 'Email Address',
    status_unstarted: 'Unstarted',
    status_in_progress: 'In Progress',
  },
  es: {
    rating_justification: 'Justificación de la evaluación',
    evidences_and_references: 'Evidencia y Referencias',
    meedan_category: 'Categoria',
    email_address: 'Email Address',
    status_unstarted: 'Sin iniciar',
    status_in_progress: 'En curso',
  },
  fr: {
    rating_justification: 'Verdict et Processus de Vérification',
    evidences_and_references: 'Evidence and Réferences',
    meedan_category: 'Catégorie',
    email_address: 'Adresse E-mail',
    status_unstarted: 'EN ATTENTE DE VÉRIFICATION',
    status_in_progress: 'EN COURS DE VÉRIFICATION',
  },
  mkd: {
    rating_justification: 'Процес на верификација и давање мислење',
    evidences_and_references: 'Докази и референци',
    meedan_category: 'category',
    email_address: 'Email Address',
    status_unstarted: 'Не е почнато',
    status_in_progress: 'Во тек',
  },
  'en-mw': {
    rating_justification: 'Verdict and Verification Process',
    evidences_and_references: 'Evidence and References',
    meedan_category: 'Category',
    email_address: 'Email Address',
  },
  'es-hn': {
    rating_justification: 'Veracidad del Contenido',
    evidences_and_references: 'Evidencia y Referencias',
    meedan_category: 'Categoría',
    email_address: 'AUTOMÁTICO - Email del usuario',
    status_unstarted: 'Verificación Pendiente',
    status_in_progress: 'En Progreso',
  },
  pt: {
    rating_justification: 'Justificativa da classificação',
    evidences_and_references: 'Evidências e referências',
    meedan_category: 'Categoria',
    email_address: 'Endereço de e-mail',
    status_unstarted: 'Verificação pendente',
    status_in_progress: 'Em andamento',
  },
  'pt-cv': {
    rating_justification: 'Processo de Verificação e Resultado',
    evidences_and_references: 'Evidências e referências',
    meedan_category: 'Category',
    email_address: 'Endereço de e-mail',
    status_unstarted: 'Verificação pendente',
    status_in_progress: 'Em andamento',
  },
  hy: {
    rating_justification: 'Verdict and Verification Process',
    evidences_and_references: 'Evidence and References',
    meedan_category: 'Category',
    email_address: 'Email Address',
    status_unstarted: 'Չսկսված',
    status_in_progress: 'Ընթացքի մեջ',
  },
  'hy-am': {
    rating_justification: 'Verdict and Verification Process',
    evidences_and_references: 'Evidence and References',
    meedan_category: 'Category',
    email_address: 'Email Address',
    status_unstarted: 'Չսկսված',
    status_in_progress: 'Ընթացքի մեջ',
  },
};

/** The language codes that have labels, for the choice offered to the person running the check */
export const MEEDAN_LABEL_LANGUAGES = Object.keys(LABELS);

/** "es-hn" is looked up as it is, then as "es" (the country first, then the language), as the old services did */
export function labelLanguages(language: string): string[] {
  const code = language.trim().toLowerCase();
  const base = code.split('-')[0];
  return [...new Set([code, base])].filter((entry) =>
    Object.hasOwn(LABELS, entry),
  );
}

export const isKnownLabelLanguage = (language: string): boolean =>
  labelLanguages(language).length > 0;

/** The label of one task or status in the language, falling back from the country to the language */
export function labelFor(language: string, key: LabelKey): string {
  for (const code of labelLanguages(language)) {
    const label = LABELS[code][key];
    if (label) return label;
  }
  return '';
}

/** Every label that can stand for the key (the country's and the language's, when they differ) */
export function labelsOf(language: string, key: LabelKey): string[] {
  return [
    ...new Set(
      labelLanguages(language)
        .map((code) => LABELS[code][key])
        .filter((label): label is string => !!label),
    ),
  ];
}

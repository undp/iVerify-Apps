import { MigrationInterface, QueryRunner } from 'typeorm';

type Texts = { en: string; fr: string; es: string };

const VERDICTS: {
  colour: string;
  name: Texts;
  description: Texts;
}[] = [
  {
    colour: '#2e7d32',
    name: { en: 'True', fr: 'Vrai', es: 'Verdadero' },
    description: {
      en: 'The claim is accurate and supported by reliable evidence.',
      fr: 'L’affirmation est exacte et étayée par des preuves fiables.',
      es: 'La afirmación es exacta y está respaldada por pruebas fiables.',
    },
  },
  {
    colour: '#7cb342',
    name: { en: 'Half True', fr: 'Partiellement vrai', es: 'Medio verdadero' },
    description: {
      en: 'The claim is partly accurate, but part of it is wrong or missing important details.',
      fr: 'L’affirmation est en partie exacte, mais une partie est erronée ou omet des détails importants.',
      es: 'La afirmación es parcialmente exacta, pero una parte es errónea o omite detalles importantes.',
    },
  },
  {
    colour: '#f9a825',
    name: { en: 'Unproven', fr: 'Non prouvé', es: 'No comprobado' },
    description: {
      en: 'There is not enough reliable evidence to confirm or refute the claim.',
      fr: 'Il n’existe pas assez de preuves fiables pour confirmer ou réfuter l’affirmation.',
      es: 'No hay pruebas fiables suficientes para confirmar o refutar la afirmación.',
    },
  },
  {
    colour: '#ef6c00',
    name: { en: 'Misleading', fr: 'Trompeur', es: 'Engañoso' },
    description: {
      en: 'The claim contains some truth but leaves out context or is presented in a way that gives a false impression.',
      fr: 'L’affirmation contient une part de vérité, mais omet du contexte ou est présentée de façon à donner une fausse impression.',
      es: 'La afirmación contiene algo de verdad, pero omite contexto o se presenta de modo que da una impresión falsa.',
    },
  },
  {
    colour: '#c62828',
    name: { en: 'False', fr: 'Faux', es: 'Falso' },
    description: {
      en: 'The claim is inaccurate and contradicted by reliable evidence.',
      fr: 'L’affirmation est inexacte et contredite par des preuves fiables.',
      es: 'La afirmación es inexacta y está desmentida por pruebas fiables.',
    },
  },
  {
    colour: '#6a1b9a',
    name: { en: 'Harmful', fr: 'Nuisible', es: 'Perjudicial' },
    description: {
      en: 'The content can cause real harm to people or groups, for example by inciting hatred or violence.',
      fr: 'Le contenu peut causer un préjudice réel à des personnes ou à des groupes, par exemple en incitant à la haine ou à la violence.',
      es: 'El contenido puede causar un daño real a personas o grupos, por ejemplo al incitar al odio o a la violencia.',
    },
  },
];

// The triage checklist of the ToR annex: public interest, backlash risk, fact versus opinion,
// signs of manipulation, verifiability
const INTAKE_CRITERIA: Texts[] = [
  {
    en: 'Is the claim of public interest?',
    fr: 'L’affirmation est-elle d’intérêt public ?',
    es: '¿La afirmación es de interés público?',
  },
  {
    en: 'Could sharing or correcting it cause a backlash?',
    fr: 'La partager ou la corriger pourrait-il provoquer une réaction hostile ?',
    es: '¿Compartirla o corregirla podría provocar una reacción adversa?',
  },
  {
    en: 'Is it a statement of fact rather than an opinion?',
    fr: 'S’agit-il d’un fait plutôt que d’une opinion ?',
    es: '¿Es una afirmación de hecho y no una opinión?',
  },
  {
    en: 'Are there signs of manipulation, such as edited media or coordinated sharing?',
    fr: 'Y a-t-il des signes de manipulation, comme des médias modifiés ou un partage coordonné ?',
    es: '¿Hay señales de manipulación, como medios editados o difusión coordinada?',
  },
  {
    en: 'Can it be verified with the sources available?',
    fr: 'Peut-on la vérifier avec les sources disponibles ?',
    es: '¿Se puede verificar con las fuentes disponibles?',
  },
];

// A starting point for the editorial review step, based on the ToR annex; admins change it to suit the team
const REVIEW_CRITERIA: Texts[] = [
  {
    en: 'The headline matches the verdict',
    fr: 'Le titre correspond au verdict',
    es: 'El titular coincide con el veredicto',
  },
  {
    en: 'Every finding is backed by a cited reference',
    fr: 'Chaque constat est étayé par une référence citée',
    es: 'Cada hallazgo está respaldado por una referencia citada',
  },
  {
    en: 'The structure follows the report template',
    fr: 'La structure suit le modèle de rapport',
    es: 'La estructura sigue la plantilla del informe',
  },
  {
    en: 'The wording is clear and the tone is neutral',
    fr: 'La formulation est claire et le ton est neutre',
    es: 'La redacción es clara y el tono es neutral',
  },
  {
    en: 'Names, dates and figures have been checked',
    fr: 'Les noms, dates et chiffres ont été vérifiés',
    es: 'Se han comprobado los nombres, fechas y cifras',
  },
];

/**
 * Starting content for a new installation: the three delivered languages, the six verdicts of the
 * ToR annex (without icons: admins upload those), and the intake and review checklists, each in English, French and Spanish. It runs once
 * per database; after that this data belongs to the admins and is never put back.
 */
export class SeedConfigurationDefaults1791885960000 implements MigrationInterface {
  name = 'SeedConfigurationDefaults1791885960000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const insert = async (sql: string, params: unknown[]): Promise<string> =>
      (await queryRunner.query(sql, params))[0].id;

    const english = await insert(
      `INSERT INTO "languages" ("code", "name", "baseLanguageId", "isBuiltIn") VALUES ($1, $2, NULL, true) RETURNING "id"`,
      ['en', 'English'],
    );
    const french = await insert(
      `INSERT INTO "languages" ("code", "name", "baseLanguageId", "isBuiltIn") VALUES ($1, $2, $3, true) RETURNING "id"`,
      ['fr', 'Français', english],
    );
    const spanish = await insert(
      `INSERT INTO "languages" ("code", "name", "baseLanguageId", "isBuiltIn") VALUES ($1, $2, $3, true) RETURNING "id"`,
      ['es', 'Español', english],
    );
    const languages: [string, keyof Texts][] = [
      [english, 'en'],
      [french, 'fr'],
      [spanish, 'es'],
    ];

    const addTexts = async (
      entityType: string,
      entityId: string,
      field: string,
      texts: Texts,
    ) => {
      for (const [languageId, code] of languages) {
        await queryRunner.query(
          `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, $2, $3, $4, $5)`,
          [languageId, entityType, entityId, field, texts[code]],
        );
      }
    };

    for (const [index, verdict] of VERDICTS.entries()) {
      const id = await insert(
        `INSERT INTO "verdicts" ("colour", "position") VALUES ($1, $2) RETURNING "id"`,
        [verdict.colour, index + 1],
      );
      await addTexts('verdict', id, 'name', verdict.name);
      await addTexts('verdict', id, 'description', verdict.description);
    }

    for (const [kind, criteria] of [
      ['intake', INTAKE_CRITERIA],
      ['review', REVIEW_CRITERIA],
    ] as const) {
      for (const [index, texts] of criteria.entries()) {
        const id = await insert(
          `INSERT INTO "criteria" ("kind", "position") VALUES ($1, $2) RETURNING "id"`,
          [kind, index + 1],
        );
        await addTexts('criterion', id, 'text', texts);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "translations"`);
    await queryRunner.query(`DELETE FROM "criteria"`);
    await queryRunner.query(`DELETE FROM "verdicts"`);
    // French and Spanish first: they point at English
    await queryRunner.query(
      `DELETE FROM "languages" WHERE "code" IN ('fr', 'es')`,
    );
    await queryRunner.query(`DELETE FROM "languages" WHERE "code" = 'en'`);
  }
}

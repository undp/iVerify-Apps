import {
  evidenceText,
  mapMeedanItem,
  TITLE_MAX,
  toDate,
  type MapOptions,
} from './meedan-mapper';
import type { MeedanNode } from './meedan.types';

const OPTIONS: MapOptions = {
  language: 'es-hn',
  resolvedStatus: 'final_approval',
};

const task = (label: string, value: string | null) => ({
  node: { fieldset: 'metadata', label, first_response_value: value },
});

/** An item shaped like the Honduras workspace */
const node = (
  over: Partial<MeedanNode> & { state?: string | null; status?: string } = {},
): MeedanNode => {
  const { state = 'published', status = 'VERDADERO', ...rest } = over;
  return {
    dbid: 3342802,
    title: '¿Es cierto lo que se dice?',
    description: 'La afirmación tal como llegó',
    status: '1733147870301',
    created_at: '1749081600',
    tasks: {
      edges: [
        task('Veracidad del Contenido', 'Se buscó en fuentes oficiales'),
        task(
          'Evidencia y Referencias',
          'Informe oficial: https://example.org/a',
        ),
        task('Categoría', 'Política'),
        task('AUTOMÁTICO - Email del usuario', 'lector@example.org'),
      ],
    },
    verification: {
      data: {
        fields: [
          { field_name: 'verification_status_status', formatted_value: status },
        ],
      },
    },
    report: state
      ? {
          data: {
            state,
            options: {
              headline: 'Titular de la verificación',
              description: 'Resumen',
              image: 'https://example.org/img.png',
            },
          },
        }
      : null,
    ...rest,
  } as MeedanNode;
};

describe('mapMeedanItem', () => {
  describe('the status and the verdict', () => {
    it('imports a published report as Published, with the Meedan status as the verdict', () => {
      const { item } = mapMeedanItem(node(), OPTIONS);
      expect(item.status).toBe('published');
      expect(item.verdict).toBe('VERDADERO');
      expect(item.sourceStatus).toBe('VERDADERO');
    });

    it('imports a paused report as Unpublished, with its verdict', () => {
      const { item } = mapMeedanItem(node({ state: 'paused' }), OPTIONS);
      expect(item.status).toBe('unpublished');
      expect(item.verdict).toBe('VERDADERO');
    });

    it('keeps an item that is still in the workflow where it is, with no verdict', () => {
      const pending = mapMeedanItem(
        node({ state: null, status: 'Verificación Pendiente' }),
        OPTIONS,
      ).item;
      expect([pending.status, pending.verdict]).toEqual(['pending', undefined]);
      const working = mapMeedanItem(
        node({ state: null, status: 'EN PROGRESO' }),
        OPTIONS,
      ).item;
      expect([working.status, working.verdict]).toEqual([
        'in_progress',
        undefined,
      ]);
    });

    it('puts an item with a verdict that was never published in at the chosen status', () => {
      const unpublished = node({ state: null, status: 'FALSO' });
      expect(mapMeedanItem(unpublished, OPTIONS).item.status).toBe(
        'final_approval',
      );
      expect(
        mapMeedanItem(unpublished, {
          ...OPTIONS,
          resolvedStatus: 'ready_for_review',
        }).item.status,
      ).toBe('ready_for_review');
    });

    it('gives no verdict to a published item whose status is a step of the work', () => {
      const { item } = mapMeedanItem(
        node({ state: 'published', status: 'En Progreso' }),
        OPTIONS,
      );
      expect([item.status, item.verdict]).toEqual(['published', undefined]);
    });

    it('compares names without regard to case or how accents are stored', () => {
      const decomposed = 'Verificacio\u0301n Pendiente';
      const { item } = mapMeedanItem(
        node({ state: null, status: decomposed.toUpperCase() }),
        OPTIONS,
      );
      expect(item.status).toBe('pending');
    });

    it('takes the verdict name from the aliases when there is one', () => {
      const { item } = mapMeedanItem(node({ status: 'ENGAÑOSO' }), {
        ...OPTIONS,
        verdictAliases: { engañoso: 'Misleading' },
      });
      expect(item.verdict).toBe('Misleading');
    });

    it('falls back to the status of the item when the verification field is missing', () => {
      const bare = node({ state: null });
      bare.verification = null;
      bare.status = 'FALSO';
      const { item, facts } = mapMeedanItem(bare, OPTIONS);
      expect(item.verdict).toBe('FALSO');
      expect(facts.meedanStatus).toBe('FALSO');
    });
  });

  describe('the fields', () => {
    it('reads the answers of the tasks by the labels of the workspace language', () => {
      const { item, facts } = mapMeedanItem(node(), OPTIONS);
      expect(item.ratingJustification).toBe('Se buscó en fuentes oficiales');
      expect(item.evidenceAndReferences).toBe(
        'Informe oficial: https://example.org/a',
      );
      expect(item.category).toBe('Política');
      expect(facts).toMatchObject({
        hasRatingJustification: true,
        hasEvidence: true,
        hasCategory: true,
        hasSubmitterEmail: true,
      });
    });

    it('finds nothing when the language of the labels is not the workspace one', () => {
      const { item } = mapMeedanItem(node(), { ...OPTIONS, language: 'fr' });
      expect(item.ratingJustification).toBe('');
      expect(item.category).toBeUndefined();
    });

    it('looks for the country first and the language second', () => {
      const english = node();
      english.tasks = {
        edges: [
          task('Category', 'Politics'),
          task('Rating Justification', 'Because'),
        ],
      };
      const { item } = mapMeedanItem(english, {
        ...OPTIONS,
        language: 'en-mw',
      });
      expect(item.category).toBe('Politics');
      // "en-mw" has no status labels of its own: those come from "en"
      expect(
        mapMeedanItem(node({ state: null, status: 'Unstarted' }), {
          ...OPTIONS,
          language: 'en-mw',
        }).item.status,
      ).toBe('pending');
    });

    it('turns the old DESCRIPTION and LINK blocks into a list of links', () => {
      expect(
        evidenceText(
          'DESCRIPTION Informe LINK https://a.org DESCRIPTION Sin enlace',
        ),
      ).toEqual({
        oldFormat: true,
        text: '- [Informe](https://a.org)\n- Sin enlace',
      });
      expect(evidenceText('Texto libre').oldFormat).toBe(false);
      expect(evidenceText('')).toEqual({ text: '', oldFormat: false });
    });

    it('maps the other fields as they are', () => {
      const { item } = mapMeedanItem(node(), OPTIONS);
      expect(item).toMatchObject({
        checkId: 3342802,
        title: 'Titular de la verificación',
        subtitle: 'Resumen',
        claim: '¿Es cierto lo que se dice?',
        description: 'La afirmación tal como llegó',
        tags: [],
        imageUrl: 'https://example.org/img.png',
      });
      expect(item.createdAt).toEqual(new Date('2025-06-05T00:00:00Z'));
    });
  });

  describe('the title', () => {
    it('is the headline of the report', () => {
      const { facts } = mapMeedanItem(node(), OPTIONS);
      expect(facts.titleFromClaim).toBe(false);
      expect(facts.hasReportHeadline).toBe(true);
    });

    it('is the claim when there is no report, cut to what a title can be', () => {
      const long = 'x'.repeat(TITLE_MAX + 50);
      const { item, facts } = mapMeedanItem(
        node({ state: null, status: 'Sin Iniciar', title: long }),
        OPTIONS,
      );
      expect(item.title).toHaveLength(TITLE_MAX);
      expect(item.title.endsWith('…')).toBe(true);
      expect(facts).toMatchObject({
        titleFromClaim: true,
        titleShortened: true,
      });
    });

    it('is the description when the claim is empty', () => {
      const { item } = mapMeedanItem(
        node({ state: null, title: '', description: 'Solo la descripción' }),
        OPTIONS,
      );
      expect(item.title).toBe('Solo la descripción');
    });
  });

  describe('the picture and the date', () => {
    it('keeps only a picture that is a web address', () => {
      const bad = node();
      (bad.report!.data!.options as { image: string }).image =
        'file:///etc/passwd';
      expect(mapMeedanItem(bad, OPTIONS).item.imageUrl).toBeUndefined();
      expect(mapMeedanItem(bad, OPTIONS).facts.hasPicture).toBe(false);
    });

    it('reads the time as seconds since 1970 or as a date', () => {
      expect(toDate('1749081600')).toEqual(new Date('2025-06-05T00:00:00Z'));
      expect(toDate(1749081600)).toEqual(new Date('2025-06-05T00:00:00Z'));
      expect(toDate('2025-06-05T00:00:00Z')).toEqual(
        new Date('2025-06-05T00:00:00Z'),
      );
    });
  });

  it('maps a category by the alias the person chose, found without regard to case', () => {
    const { item } = mapMeedanItem(node(), {
      ...OPTIONS,
      categoryAliases: { política: 'Politics' },
    });
    expect(item.category).toBe('Politics');
    expect(mapMeedanItem(node(), OPTIONS).item.category).toBe('Política');
  });

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'does not mistake the name "%s" for something every object has',
    (name) => {
      const odd = node({ status: name });
      odd.tasks = {
        edges: [task('Categoría', name)],
      };
      const { item } = mapMeedanItem(odd, {
        ...OPTIONS,
        categoryAliases: {},
        verdictAliases: {},
      });
      expect(item.category).toBe(name);
      expect(item.verdict).toBe(name);
      expect(item.status).toBe('published');
    },
  );

  it('takes the first of a list of report options', () => {
    const listed = node();
    listed.report = {
      data: {
        state: 'published',
        options: [{ headline: 'Primero' }, { headline: 'Segundo' }],
      },
    };
    expect(mapMeedanItem(listed, OPTIONS).item.title).toBe('Primero');
  });
});

#!/usr/bin/env node
/**
 * A stand-in for the Meedan Check GraphQL API, for trying the migration collection without a Meedan
 * account.
 *
 *   node apps/backoffice/tools/mock-meedan.mjs [port]            (default 4040)
 *
 * Then give the collection  meedanUrl = http://localhost:4040/graphql,  meedanApiKey = mock-token
 * and meedanWorkspaceId = iverify-mock.
 *
 * It understands the three shapes of query the collection sends (the team, and the search with a
 * count or with a page of items) and ignores which fields were asked for: every item always has all
 * of them. The items are made up, in the shapes the old publisher reads: statuses in the usual
 * mix, reports published, paused or missing, task answers in the old "DESCRIPTION ... LINK ..." and in
 * the Markdown form, some trashed and some spam. Set MOCK_BAD=1 to add items that cannot be imported
 * (a title that is too long, a status that is not known).
 */
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';

const port = Number(process.argv[2]) || 4040;
const TOKEN = process.env.MOCK_MEEDAN_TOKEN || 'mock-token';
const TEAM = process.env.MOCK_MEEDAN_TEAM || 'iverify-mock';
const COUNT = Number(process.env.MOCK_COUNT) || 47;

// The statuses of the Honduras workspace, as its report showed them: an id and an upper case label
const STATUSES = [
  { id: '1655305209733', label: 'VERIFICACIÓN PENDIENTE' },
  { id: '1733147907286', label: 'ENGAÑOSO' },
  { id: '1733147769307', label: 'FALSO' },
  { id: '1733147870301', label: 'VERDADERO' },
  { id: '1733147870301', label: 'VERDADERO' },
  { id: '1733147991240', label: 'NO COMPROBADO' },
  { id: 'in-progress', label: 'EN PROGRESO' },
];
const CATEGORIES = [
  'Política',
  'Economía',
  'Seguridad',
  'Género y Sociedad',
  'Medio Ambiente y Salud',
  'Elecciones 2025',
];

const LONG_CLAIM =
  'Se ha diseminado en X un reproche hacia el Partido Liberal por no participar en la votación del presupuesto de las elecciones generales de 2025. La ausencia de los diputados en la sesión del Congreso en la que se sometió a votación el presupuesto para las elecciones generales ha hecho que se levante una ola de críticas en las redes sociales y se hable de ello';

const field = (field_name, value, formatted_value = value) => ({
  annotation_type: 'verification_status',
  field_name,
  field_type: field_name === 'verification_status_status' ? 'select' : 'text',
  value,
  formatted_value,
});

/** Items 0..COUNT-1, one about every 10 days from 5 June 2025, oldest first, shaped like the Honduras workspace. */
function makeItems() {
  const items = [];
  const first = Date.UTC(2025, 5, 5);
  for (let i = 0; i < COUNT; i++) {
    const status = STATUSES[i % STATUSES.length];
    const workflow = ['VERIFICACIÓN PENDIENTE', 'EN PROGRESO'].includes(
      status.label,
    );
    // Every item that has a verdict has a published report, as in the sample; an old one was paused
    const state = workflow ? null : i % 11 === 0 ? 'paused' : 'published';
    const claim =
      i % 3 === 0
        ? LONG_CLAIM
        : `¿Es cierto lo que se dice sobre el tema ${i}?`;
    items.push({
      dbid: 3342802 + i * 7,
      id:
        Buffer.from(`ProjectMedia/${3342802 + i * 7}`).toString('base64') +
        '\n',
      // In this workspace the title and the description are both the claim as it was sent in
      title: claim,
      description: claim,
      status: status.id,
      created_at: String(Math.floor((first + i * 10 * 86400000) / 1000)),
      archived: i % 9 === 4 ? 1 : i % 13 === 6 ? 2 : 0,
      // Only workflow folders, never content tags
      tags: {
        edges:
          i % 5 === 0
            ? [
                {
                  node: {
                    tag_text: '2 - Página Web Chekiá - Bandeja de Entrada',
                  },
                },
              ]
            : [],
      },
      tasks: {
        edges: [
          [
            'Veracidad del Contenido',
            workflow
              ? null
              : `El Sistema Chekiá ha verificado este contenido y ha determinado que es ${status.label.toLowerCase()}. Para verificarlo se buscó la noticia en fuentes oficiales (${i}).`,
          ],
          [
            'Evidencia y Referencias',
            workflow
              ? null
              : `Informe oficial ${i} en Diario El Heraldo: https://www.elheraldo.hn/honduras/informe-${i}\nSegunda fuente: https://example.org/fuente/${i}`,
          ],
          ['Tipo de Contenido', workflow ? null : 'Desinformación'],
          ['Categoría', workflow ? null : CATEGORIES[i % CATEGORIES.length]],
          [
            'AUTOMÁTICO - Mensaje de la Línea de Reporte de la Página Web',
            null,
          ],
          [
            'AUTOMÁTICO - Email del usuario',
            i % 8 === 0 ? `lector${i}@example.org` : null,
          ],
          ['AUTOMÁTICO - Subir archivos', null],
          ['AUTOMÁTICO - Enlace URL de audio', null],
          ['AUTOMÁTICO - Mensaje', null],
          ['AUTOMÁTICO - Fecha de Transmisión del Contenido', null],
        ].map(([label, first_response_value]) => ({
          node: { fieldset: 'metadata', label, first_response_value },
        })),
      },
      type: 'Claim',
      url: null,
      language: 'es',
      updated_at: String(Math.floor((first + i * 10 * 86400000) / 1000) + 3600),
      assignments: { edges: [] },
      claim_description: { description: claim, context: null },
      fact_check: null,
      verification: {
        data: {
          fields: [
            field('verification_status_status', status.id, status.label),
            field(
              'external_id',
              `facebook-iverify-honduras-cheki-${3342802 + i * 7}`,
            ),
            field('title', ''),
          ],
          indexable: `. . . . . . . ${status.id}`,
        },
      },
      report: state
        ? {
            data: {
              state,
              first_published: String(
                Math.floor((first + i * 10 * 86400000) / 1000) + 7200,
              ),
              last_published: String(
                Math.floor((first + i * 10 * 86400000) / 1000) + 9000,
              ),
              published_count: 1 + (i % 4),
              options: {
                language: 'es',
                headline: `Titular de la verificación ${i}`,
                title: `Titular de la verificación ${i}`,
                description: `Resumen de la verificación ${i}`,
                text: `Texto largo de la verificación ${i}`,
                status_label: status.label,
                // Most pictures can be fetched; some are gone, and one is a page and not a picture
                image:
                  i % 7 === 3
                    ? `http://localhost:${port}/img/gone-${i}.png`
                    : i % 7 === 5
                      ? `http://localhost:${port}/img/page-${i}.png`
                      : `http://localhost:${port}/img/ok-${i}.png`,
                published_article_url:
                  i % 2 ? `https://x.com/user/status/${i}` : '',
              },
            },
          }
        : null,
    });
  }
  if (process.env.MOCK_BAD === '1') {
    const at = Math.floor(Date.UTC(2026, 0, 1) / 1000);
    items.push(
      {
        ...items[2],
        dbid: 9001,
        id: 'bad1',
        description: 'x'.repeat(60000),
        created_at: String(at),
        archived: 0,
      },
      {
        ...items[2],
        dbid: 9002,
        id: 'bad2',
        created_at: String(at + 1),
        archived: 0,
        verification: {
          data: {
            fields: [field('verification_status_status', 'zz', 'ESTADO RARO')],
          },
        },
      },
    );
  }
  return items;
}

const ITEMS = makeItems();

// What this version of the mock knows, so that asking for something else fails as it does in Meedan
const ITEM_FIELDS = new Set([
  'dbid',
  'id',
  'title',
  'description',
  'status',
  'created_at',
  'tags',
  'tasks',
  'verification',
  'report',
  'archived',
  'type',
  'url',
  'language',
  'updated_at',
  'assignments',
  'claim_description',
  'fact_check',
  'source',
  'media',
  'log',
  'comments_count',
  'linked_items_count',
  'requests_count',
  'last_status',
  'user',
  'account',
]);
const TEAM_FIELDS = new Set([
  'name',
  'slug',
  'medias_count',
  'verification_statuses',
  'team_tasks',
  'projects',
  'members_count',
  'dbid',
  'created_at',
  'archived',
]);
const unknownField = (type, name) => ({
  errors: [{ message: `Field '${name}' doesn't exist on type '${type}'` }],
});

/** A small picture of one colour, so there is something real to fetch. */
function picture(shade) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, body) => {
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    typed.copy(out, 4);
    out.writeUInt32BE(crc(typed), 8 + body.length);
    return out;
  };
  const width = 120;
  const height = 80; // not 16:9: Meedan pictures are not cropped to the shape used here
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  head[9] = 2;
  const row = Buffer.alloc(1 + width * 3, shade);
  row[0] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk(
      'IDAT',
      deflateSync(Buffer.concat(Array.from({ length: height }, () => row))),
    ),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

function search(query) {
  const argument = /search\s*\(\s*query:\s*("(?:[^"\\]|\\.)*")/.exec(query);
  if (!argument) return null;
  const filter = JSON.parse(JSON.parse(argument[1]));
  const start = filter.range?.created_at?.start_time
    ? Date.parse(filter.range.created_at.start_time)
    : -Infinity;
  const end = filter.range?.created_at?.end_time
    ? Date.parse(filter.range.created_at.end_time)
    : Infinity;
  let found = ITEMS.filter((item) => {
    const created = Number(item.created_at) * 1000;
    return (
      created >= start &&
      created <= end &&
      (filter.archived === undefined || item.archived === filter.archived)
    );
  });
  if (filter.verification_status) {
    found = found.filter((item) =>
      filter.verification_status.includes(item.status),
    );
  }
  found.sort((a, b) => Number(a.created_at) - Number(b.created_at));
  if (filter.sort_type === 'DESC') found.reverse();

  const result = { number_of_results: found.length };
  const medias = /medias\s*\(([^)]*)\)/.exec(query);
  if (medias) {
    const first = Number(/first:\s*(\d+)/.exec(medias[1])?.[1]) || 20;
    const after = /after:\s*"([^"]*)"/.exec(medias[1])?.[1];
    const from = after
      ? Number(Buffer.from(after, 'base64').toString()) + 1
      : 0;
    const page = found.slice(from, from + first);
    result.medias = {
      pageInfo: {
        hasNextPage: from + first < found.length,
        endCursor: page.length
          ? Buffer.from(String(from + page.length - 1)).toString('base64')
          : null,
      },
      edges: page.map((node) => ({ node })),
    };
  }
  return { search: result };
}

createServer(async (req, res) => {
  // The pictures of the reports, open to everyone like the real ones
  const img = /^\/img\/(ok|gone|page)-(\d+)\.png$/.exec(req.url ?? '');
  if (req.method === 'GET' && img) {
    if (img[1] === 'gone') {
      res.writeHead(404);
      return res.end('not here');
    }
    if (img[1] === 'page') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<html><body>Sign in to see this picture</body></html>');
    }
    res.writeHead(200, { 'Content-Type': 'image/png' });
    return res.end(picture(40 + (Number(img[2]) % 200)));
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'not found' });
  if (req.headers['x-check-token'] !== TOKEN) {
    return send(res, 401, {
      errors: [{ message: 'Invalid token', code: 'AUTHENTICATION' }],
    });
  }
  if (req.headers['x-check-team'] !== TEAM) {
    return send(res, 200, { errors: [{ message: 'Team not found' }] });
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const { query = '' } = JSON.parse(Buffer.concat(chunks).toString() || '{}');

  try {
    if (/query\s*\{\s*__typename\s*\}/.test(query))
      return send(res, 200, { data: { __typename: 'Query' } });
    // One optional field of the team or of an item, asked for on its own
    const teamProbe = /team\s*\(\s*slug:\s*"[^"]*"\)\s*\{\s*([A-Za-z_]+)/.exec(
      query,
    );
    if (
      teamProbe &&
      !/medias_count/.test(query) &&
      !TEAM_FIELDS.has(teamProbe[1])
    ) {
      return send(res, 200, unknownField('Team', teamProbe[1]));
    }
    const itemProbe = /node\s*\{\s*dbid\s+([A-Za-z_]+)/.exec(query);
    if (itemProbe && !ITEM_FIELDS.has(itemProbe[1])) {
      return send(res, 200, unknownField('ProjectMedia', itemProbe[1]));
    }
    // A query can ask for the team and the search together
    const data = {};
    const team = /team\s*\(\s*slug:\s*"([^"]+)"/.exec(query);
    if (team) {
      data.team = {
        name: 'iVerify (mock)',
        slug: team[1],
        medias_count: ITEMS.length,
        verification_statuses: {
          default: 'unstarted',
          statuses: STATUSES.map(({ id, label }) => ({
            id,
            label,
            locales: { es: { label } },
          })),
        },
        team_tasks: {
          edges: [
            'Rating Justification',
            'Evidence and References',
            'Category',
            'Email Address',
          ].map((label) => ({
            node: {
              label,
              type: 'free_text',
              fieldset: 'tasks',
              description: '',
            },
          })),
        },
        projects: { edges: [{ node: { dbid: 1, title: 'Default folder' } }] },
        members_count: 12,
      };
    }
    Object.assign(data, search(query));
    if (Object.keys(data).length) return send(res, 200, { data });
  } catch (error) {
    return send(res, 200, {
      errors: [{ message: `Could not read the query: ${error.message}` }],
    });
  }
  return send(res, 200, {
    errors: [{ message: 'The mock does not understand this query' }],
  });
}).listen(port, () =>
  console.log(`mock Meedan on ${port}, ${ITEMS.length} items`),
);

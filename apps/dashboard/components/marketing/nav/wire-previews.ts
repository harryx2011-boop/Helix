// The Wire Preview table: one true request and response per endpoint, with where each comes from.
import { ENDPOINTS, PRODUCTS, TAB_GROUPS, type EndpointDef } from '@/lib/catalog';

export type PreviewId =
  | 'search'
  | 'map'
  | 'scrape'
  | 'document'
  | 'extract'
  | 'screenshot'
  | 'crawl'
  | 'interact'
  | 'monitor'
  | 'agent';

export type JsonObject = Record<string, unknown>;

export interface PreviewSource {
  requestSchema: string;
  responseSchema: string;
  routeFile: string;
  freeFields?: readonly string[];
}

export interface WirePreview {
  id: PreviewId;
  name: string;
  sentence: string;
  method: 'POST';
  path: string;
  route: string;
  docsHref: string;
  status: number;
  request: JsonObject;
  response: JsonObject;
  source: PreviewSource;
}

const SAMPLE_ID = '0b8f2c4e-5a1d-4e7b-9c3a-6d2f8e1a7b50';

type Detail = Pick<WirePreview, 'sentence' | 'status' | 'request' | 'response' | 'source'> &
  Partial<Pick<WirePreview, 'docsHref'>>;

const DETAILS: Record<PreviewId, Detail> = {
  search: {
    sentence: 'Search the web and read every result in the same call.',
    status: 200,
    request: { query: 'transactional email APIs', limit: 5, scrapeOptions: { formats: ['markdown'] } },
    response: {
      success: true,
      data: {
        web: [
          {
            url: 'https://example.com/transactional-email',
            title: 'Transactional email APIs',
            description: 'The result snippet from your search backend.',
            position: 1,
            markdown: '# Transactional email APIs\n...',
          },
        ],
      },
      warnings: [],
    },
    source: { requestSchema: 'SearchRequest', responseSchema: 'SearchResponse', routeFile: 'apps/api/src/routes/search.ts' },
  },
  map: {
    sentence: "List a site's URLs without reading them.",
    status: 200,
    request: { url: 'https://example.com' },
    response: {
      success: true,
      links: [{ url: 'https://example.com/', title: 'Example Domain', source: 'links' }],
      truncated: false,
    },
    source: { requestSchema: 'MapRequest', responseSchema: 'MapResponse', routeFile: 'apps/api/src/routes/map.ts' },
  },
  scrape: {
    sentence: 'One URL in, clean markdown, JSON or a screenshot out.',
    status: 200,
    request: { url: 'https://example.com', formats: ['markdown'] },
    response: {
      success: true,
      data: {
        markdown: '# Example Domain\n\nThis domain is for use in illustrative examples in documents.\n...',
        metadata: { title: 'Example Domain', sourceUrl: 'https://example.com', statusCode: 200, tier: 'plain' },
      },
      warnings: [],
    },
    source: { requestSchema: 'ScrapeRequest', responseSchema: 'ScrapeResponse', routeFile: 'apps/api/src/routes/scrape.ts' },
  },
  document: {
    sentence: 'PDF, DOCX, PPTX and XLSX in, markdown or JSON out.',
    status: 200,
    request: { op: 'parse', url: 'https://example.com/files/report.pdf', formats: ['markdown'], ocr: 'auto' },
    response: {
      success: true,
      data: {
        markdown: '# Report\n...',
        metadata: {
          fileType: 'pdf',
          needsOcr: false,
          ocrUsed: false,
          sourceUrl: 'https://example.com/files/report.pdf',
        },
      },
      warnings: [],
    },
    source: { requestSchema: 'DocumentRequest', responseSchema: 'ParseResponse', routeFile: 'apps/api/src/routes/document.ts' },
  },
  extract: {
    sentence: 'Describe the shape you want, get typed rows back with their source.',
    status: 200,
    request: { urls: ['https://example.com'], prompt: 'the page title and what the page says the domain is for' },
    response: {
      success: true,
      data: [
        {
          title: 'Example Domain',
          purpose: 'illustrative examples in documents',
          _source: { url: 'https://example.com' },
        },
      ],
      dropped: [],
      warnings: [],
    },
    source: {
      requestSchema: 'ExtractRequest',
      responseSchema: 'ExtractResponse',
      routeFile: 'apps/api/src/routes/extract.ts',
      freeFields: ['data[].title', 'data[].purpose'],
    },
  },
  screenshot: {
    sentence: 'Full page, viewport or one element, at any device size.',
    status: 200,
    request: { url: 'https://example.com', fullPage: true, format: 'png', viewport: { width: 1440, height: 900 } },
    response: {
      success: true,
      data: {
        screenshot: 'data:image/png;base64,...',
        format: 'png',
        metadata: { sourceUrl: 'https://example.com', statusCode: 200, tier: 'browser' },
      },
      warnings: [],
    },
    source: {
      requestSchema: 'ScreenshotRequest',
      responseSchema: 'ScreenshotResponse',
      routeFile: 'apps/api/src/routes/screenshot.ts',
    },
  },
  crawl: {
    sentence: 'Read a whole site; the call hands back a job to poll.',
    status: 202,
    request: { url: 'https://example.com', limit: 100, maxDepth: 3 },
    response: { success: true, id: SAMPLE_ID, jobId: SAMPLE_ID, url: `/v1/crawl/${SAMPLE_ID}` },
    source: { requestSchema: 'CrawlRequest', responseSchema: 'JobAccepted', routeFile: 'apps/api/src/routes/crawl.ts' },
  },
  interact: {
    sentence: 'Drive a browser session: click, type, scroll, extract.',
    status: 200,
    request: { url: 'https://example.com', actions: [{ type: 'extract', prompt: 'What is this page for?' }] },
    response: {
      success: true,
      sessionId: SAMPLE_ID,
      sessionOpen: false,
      url: 'https://example.com/',
      output: 'It is an example domain for use in documents.',
      actionsRun: 1,
    },
    source: {
      requestSchema: 'InteractRequest',
      responseSchema: 'InteractResponse',
      routeFile: 'apps/api/src/routes/interact.ts',
    },
  },
  monitor: {
    sentence: 'Re-read a page on a schedule and get told when it changes.',
    status: 201,
    request: { url: 'https://example.com/pricing', schedule: '0 * * * *', sensitivity: 'significant' },
    response: {
      success: true,
      id: SAMPLE_ID,
      monitorId: SAMPLE_ID,
      url: 'https://example.com/pricing',
      schedule: { cron: '0 * * * *', timezone: 'UTC' },
      sensitivity: 'significant',
      status: 'active',
    },
    source: { requestSchema: 'MonitorRequest', responseSchema: 'Monitor', routeFile: 'apps/api/src/routes/monitor.ts' },
  },
  agent: {
    sentence: 'Describe the data in a sentence and get the JSON Schema back.',
    status: 200,
    docsHref: '/docs/api-reference',
    request: { prompt: 'every plan name and its monthly price' },
    response: {
      success: true,
      schema: {
        type: 'object',
        properties: { name: { type: 'string' }, monthlyPrice: { type: 'number' } },
      },
      summary: 'One row per plan: its name and monthly price.',
    },
    source: {
      requestSchema: 'AgentSchemaRequest',
      responseSchema: 'AgentSchemaResponse',
      routeFile: 'apps/api/src/routes/agent.ts',
    },
  },
};

type Base = Pick<WirePreview, 'id' | 'name' | 'path' | 'route'>;

const AGENT_BASE: Base = { id: 'agent', name: 'Agent', path: '/v1/agent/schema', route: '/agent' };

const fromCatalog = (e: EndpointDef): Base => ({ id: e.id as PreviewId, name: e.name, path: e.path, route: e.route });

const build = (base: Base): WirePreview => {
  const detail = DETAILS[base.id];
  return { ...base, method: 'POST', docsHref: detail.docsHref ?? `/docs/${base.id}`, ...detail };
};

export const PREVIEW_GROUPS: readonly (readonly WirePreview[])[] = [
  ...TAB_GROUPS.map((group) => PRODUCTS.filter((e) => e.group === group).map((e) => build(fromCatalog(e)))),
  [build(AGENT_BASE)],
].filter((g) => g.length > 0);

export const WIRE_PREVIEWS: readonly WirePreview[] = PREVIEW_GROUPS.flat();

export const PREVIEW_IDS: readonly PreviewId[] = WIRE_PREVIEWS.map((p) => p.id);

export const DEFAULT_PREVIEW_ID: PreviewId = 'scrape';

export const UNPREVIEWED: readonly string[] = ENDPOINTS.filter((e) => e.product && !(e.id in DETAILS)).map((e) => e.id);

export function previewById(id: PreviewId): WirePreview {
  const found = WIRE_PREVIEWS.find((p) => p.id === id);
  if (!found) throw new Error(`No wire preview for ${id}`);
  return found;
}

const BODY_INDENT = 2;

export const requestText = (p: WirePreview): string =>
  `${p.method} ${p.path}\nAuthorization: Bearer helix-YOUR_KEY\n\n${JSON.stringify(p.request, null, BODY_INDENT)}`;

export const responseText = (p: WirePreview): string => JSON.stringify(p.response, null, BODY_INDENT);

const STATUS_TEXT: Record<number, string> = { 200: 'OK', 201: 'Created', 202: 'Accepted' };

export const statusText = (p: WirePreview): string => `${p.status} ${STATUS_TEXT[p.status] ?? ''}`.trim();

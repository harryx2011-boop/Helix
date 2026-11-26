// @vitest-environment node
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENDPOINTS } from '@/lib/catalog';
import {
  DEFAULT_PREVIEW_ID,
  PREVIEW_IDS,
  UNPREVIEWED,
  WIRE_PREVIEWS,
  requestText,
  responseText,
  statusText,
} from './wire-previews';

type Schema = Record<string, any>;

const REPO = join(__dirname, '..', '..', '..', '..', '..');
const requireFromApi = createRequire(join(REPO, 'apps', 'api', 'package.json'));
const yaml = requireFromApi('js-yaml') as { load: (text: string) => any };
const SPEC = yaml.load(readFileSync(join(REPO, 'openapi.yaml'), 'utf8'));
const SCHEMAS: Record<string, Schema> = SPEC.components.schemas;

const resolve = (schema: Schema): Schema => {
  if (schema.$ref) {
    const name = String(schema.$ref).split('/').pop() as string;
    const target = SCHEMAS[name];
    if (!target) throw new Error(`Unresolved $ref ${schema.$ref}`);
    return resolve(target);
  }
  if (schema.allOf) {
    const parts = (schema.allOf as Schema[]).map(resolve);
    return {
      ...schema,
      properties: Object.assign({}, ...parts.map((p) => p.properties ?? {})),
      required: parts.flatMap((p) => p.required ?? []),
      additionalProperties: parts.some((p) => p.additionalProperties === true) || undefined,
    };
  }
  return schema;
};

const typeOf = (value: unknown): string =>
  value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;

const typeFits = (declared: unknown, value: unknown): boolean => {
  if (declared === undefined) return true;
  const list = (Array.isArray(declared) ? declared : [declared]) as string[];
  const actual = typeOf(value);
  return list.some((t) => t === actual || (t === 'number' && actual === 'integer') || (t === 'object' && actual === 'object'));
};

interface Walk {
  errors: string[];
  free: string[];
}

function walk(value: unknown, raw: Schema | undefined, path: string, out: Walk, requireAll: boolean): void {
  if (!raw) return;
  if (raw.oneOf || raw.anyOf) {
    const variants = (raw.oneOf ?? raw.anyOf) as Schema[];
    const attempts = variants.map((v) => {
      const trial: Walk = { errors: [], free: [] };
      walk(value, v, path, trial, requireAll);
      return trial;
    });
    const ok = attempts.find((a) => a.errors.length === 0);
    if (ok) out.free.push(...ok.free);
    else out.errors.push(`${path}: matches no variant (${attempts.map((a) => a.errors[0]).join(' | ')})`);
    return;
  }
  const schema = resolve(raw);
  if (!typeFits(schema.type, value)) {
    out.errors.push(`${path}: ${typeOf(value)} is not ${JSON.stringify(schema.type)}`);
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) out.errors.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (Array.isArray(value)) {
    value.forEach((item) => walk(item, schema.items, `${path}[]`, out, requireAll));
    return;
  }
  if (value === null || typeof value !== 'object') return;
  const props: Record<string, Schema> = schema.properties ?? {};
  const keys = Object.keys(value as object);
  const freeForm = Object.keys(props).length === 0;
  if (requireAll) {
    for (const required of schema.required ?? []) {
      if (!keys.includes(required)) out.errors.push(`${path || '$'}: required field ${required} missing`);
    }
  }
  for (const key of keys) {
    const here = path ? `${path}.${key}` : key;
    if (key in props) walk((value as Record<string, unknown>)[key], props[key], here, out, requireAll);
    else if (freeForm) continue;
    else if (schema.additionalProperties === true) out.free.push(here);
    else out.errors.push(`${here}: not a field of the schema`);
  }
}

const check = (value: unknown, schemaName: string, requireAll: boolean): Walk => {
  const out: Walk = { errors: [], free: [] };
  walk(value, SCHEMAS[schemaName], '', out, requireAll);
  return out;
};

describe('wire previews against the contract', () => {
  it('covers every product endpoint and no more', () => {
    expect(UNPREVIEWED).toEqual([]);
    const products = ENDPOINTS.filter((e) => e.product).map((e) => e.id);
    expect(PREVIEW_IDS.filter((id) => id !== 'agent').sort()).toEqual([...products].sort());
    expect(PREVIEW_IDS).toContain(DEFAULT_PREVIEW_ID);
  });

  for (const preview of WIRE_PREVIEWS) {
    describe(preview.id, () => {
      it('names schemas that exist', () => {
        expect(SCHEMAS[preview.source.requestSchema], preview.source.requestSchema).toBeDefined();
        expect(SCHEMAS[preview.source.responseSchema], preview.source.responseSchema).toBeDefined();
      });

      it('sends a request the schema accepts: every field exists and the required ones are present', () => {
        expect(check(preview.request, preview.source.requestSchema, true).errors).toEqual([]);
      });

      it('shows a response whose every field exists in the schema', () => {
        expect(check(preview.response, preview.source.responseSchema, false).errors).toEqual([]);
      });

      it('declares exactly the free-form fields the schema leaves open', () => {
        const found = [
          ...check(preview.request, preview.source.requestSchema, false).free,
          ...check(preview.response, preview.source.responseSchema, false).free,
        ].sort();
        expect(found).toEqual([...(preview.source.freeFields ?? [])].sort());
      });

      it('has one sentence, a path under /v1 and a route that sends the reply', () => {
        expect(preview.sentence.match(/[.!?](\s|$)/g)?.length).toBe(1);
        expect(preview.path.startsWith('/v1/')).toBe(true);
        const route = readFileSync(join(REPO, preview.source.routeFile), 'utf8');
        expect(route).toContain(preview.path.replace('/v1', ''));
        if (preview.status !== 200) expect(route).toContain(`code(${preview.status})`);
      });

      it('formats to text a reader can copy and parses back to the same response', () => {
        expect(requestText(preview).startsWith(`${preview.method} ${preview.path}\n`)).toBe(true);
        expect(JSON.parse(responseText(preview))).toEqual(preview.response);
        expect(statusText(preview).startsWith(String(preview.status))).toBe(true);
      });
    });
  }

  it('shows the key prefix the API accepts, read from the key check', () => {
    const source = readFileSync(join(REPO, 'apps', 'api', 'src', 'core', 'api-keys.ts'), 'utf8');
    const prefix = /const PREFIX = '([^']+)'/.exec(source)?.[1];
    expect(prefix).toBe('helix-');
    for (const preview of WIRE_PREVIEWS) expect(requestText(preview)).toContain(`Authorization: Bearer ${prefix}`);
  });

  it('keeps invented figures out: no timing, byte, token or total field in any response', () => {
    const banned = /timingMs|bytes|tokens|usage|latency|estimated|total|count/i;
    for (const preview of WIRE_PREVIEWS) expect(responseText(preview), preview.id).not.toMatch(banned);
  });
});

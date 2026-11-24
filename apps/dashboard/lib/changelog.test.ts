import { describe, expect, it } from 'vitest';
import { resolveMarkdownTwin } from './markdown-twins';
import {
  CHANGELOG,
  CHANGELOG_EMPTY,
  compareSemver,
  formatDate,
  groupBySeries,
  seriesOf,
  validateChangelog,
  versionId,
  type ChangelogEntry,
} from './changelog';

const entry = (over: Partial<ChangelogEntry>): ChangelogEntry => ({
  version: '1.0.0',
  date: '2026-01-01',
  kind: 'tagged',
  commit: 'abcdef1',
  lead: 'A lead.',
  body: ['One sentence.'],
  ...over,
});

describe('CHANGELOG data', () => {
  it('is sound: shape, order, dates and voice', () => {
    expect(validateChangelog(CHANGELOG)).toEqual([]);
  });

  it('descends strictly by version with one entry per version', () => {
    const versions = CHANGELOG.map((e) => e.version);
    expect(new Set(versions).size).toBe(versions.length);
    for (let i = 1; i < versions.length; i += 1) {
      expect(compareSemver(versions[i - 1]!, versions[i]!)).toBeGreaterThan(0);
    }
  });

  it('never lists a version above the root manifest version', async () => {
    const { default: pkg } = await import('../package.json');
    if (CHANGELOG[0]) expect(compareSemver(CHANGELOG[0].version, pkg.version)).toBeLessThanOrEqual(0);
  });

  it('gives every minor and major release a lead', () => {
    for (const e of CHANGELOG) {
      if (e.kind !== 'baseline' && e.version.endsWith('.0')) expect(e.lead, e.version).toBeTruthy();
    }
  });
});

describe('validateChangelog', () => {
  it('flags an ascending pair', () => {
    const problems = validateChangelog([entry({ version: '1.0.0' }), entry({ version: '1.1.0' })]);
    expect(problems.join('\n')).toMatch(/must descend/);
  });

  it('flags a duplicate version', () => {
    expect(validateChangelog([entry({}), entry({})]).join('\n')).toMatch(/listed twice/);
  });

  it('flags a missing lead on a minor release', () => {
    const { lead: _lead, ...rest } = entry({ version: '1.2.0' });
    expect(validateChangelog([rest as ChangelogEntry]).join('\n')).toMatch(/needs a lead/);
  });

  it('flags voice breaks', () => {
    const bad = entry({ body: ['This is amazing! It is seamless — really.'] });
    const text = validateChangelog([bad]).join('\n');
    expect(text).toMatch(/exclamation/);
    expect(text).toMatch(/hype word/);
  });

  it('flags a bad date and an empty body', () => {
    const text = validateChangelog([entry({ date: '2026-13-40', body: [] })]).join('\n');
    expect(text).toMatch(/date/);
    expect(text).toMatch(/body is empty/);
  });
});

describe('helpers', () => {
  it('builds anchor ids and series labels', () => {
    expect(versionId('1.2.3')).toBe('v1-2-3');
    expect(seriesOf('1.10.3')).toBe('1.10');
  });

  it('groups by minor series without reordering', () => {
    const list = [entry({ version: '1.2.1' }), entry({ version: '1.2.0' }), entry({ version: '1.1.0' })];
    const groups = groupBySeries(list);
    expect(groups.flatMap((g) => g.entries.map((e) => e.version))).toEqual(['1.2.1', '1.2.0', '1.1.0']);
    expect(groups[0]).toMatchObject({ label: '1.2', id: 'series-1-2' });
    expect(groups[1]?.entries.map((e) => e.version)).toEqual(['1.1.0']);
  });

  it('formats dates without a locale or time zone', () => {
    expect(formatDate('2026-10-07')).toBe('October 7, 2026');
  });

  it('compares versions numerically, not as text', () => {
    expect(compareSemver('1.10.0', '1.9.2')).toBeGreaterThan(0);
  });
});

describe('with no entries', () => {
  it('validates, groups to nothing and shows one plain sentence in the markdown twin', async () => {
    expect(validateChangelog([])).toEqual([]);
    expect(groupBySeries([])).toEqual([]);
    const text = (await resolveMarkdownTwin('changelog')) ?? '';
    expect(text).toContain(CHANGELOG_EMPTY);
    expect(text).not.toMatch(/^## /m);
  });
});

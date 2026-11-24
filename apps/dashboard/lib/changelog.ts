export type ReleaseKind = 'tagged' | 'untagged' | 'foreign-tag' | 'baseline';

export interface ChangelogEntry {
  version: string;
  date: string;
  kind: ReleaseKind;
  commit: string;
  lead?: string;
  body: readonly string[];
}

export const CHANGELOG: readonly ChangelogEntry[] = [];

export const CHANGELOG_EMPTY = 'No releases are listed yet.';

export interface ChangelogSeries {
  id: string;
  label: string;
  entries: readonly ChangelogEntry[];
}

export function versionId(version: string): string {
  return `v${version.replace(/\./g, '-')}`;
}

export function seriesOf(version: string): string {
  return version.split('.').slice(0, 2).join('.');
}

export function groupBySeries(entries: readonly ChangelogEntry[] = CHANGELOG): ChangelogSeries[] {
  const out: { id: string; label: string; entries: ChangelogEntry[] }[] = [];
  for (const entry of entries) {
    const label = seriesOf(entry.version);
    const last = out[out.length - 1];
    if (last && last.label === label) last.entries.push(entry);
    else out.push({ id: `series-${label.replace('.', '-')}`, label, entries: [entry] });
  }
  return out;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function kindNote(entry: Pick<ChangelogEntry, 'kind' | 'version'>): string {
  if (entry.kind === 'tagged') return `Tag v${entry.version}`;
  if (entry.kind === 'untagged') return 'No tag';
  if (entry.kind === 'foreign-tag') return 'Tag from Canvas';
  return 'Baseline, never released';
}

const SEMVER = /^\d+\.\d+\.\d+$/;
const HYPE = /\b(revolutionary|game-changing|seamless(ly)?|unlock(s|ed|ing)?|supercharge[sd]?|empower(s|ed|ing)?|cutting-edge|amazing|magical|excited|thrilled|journey|blazing)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;

export function validateChangelog(entries: readonly ChangelogEntry[] = CHANGELOG): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  entries.forEach((e, i) => {
    const at = `entry ${e.version}`;
    if (!SEMVER.test(e.version)) problems.push(`${at}: version is not MAJOR.MINOR.PATCH`);
    if (seen.has(e.version)) problems.push(`${at}: listed twice`);
    seen.add(e.version);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || Number.isNaN(Date.parse(e.date))) problems.push(`${at}: date is not YYYY-MM-DD`);
    if (!/^[0-9a-f]{7}$/.test(e.commit)) problems.push(`${at}: commit is not a 7-character hash`);
    if (e.body.length === 0 || e.body.some((p) => p.trim() === '')) problems.push(`${at}: body is empty`);
    const patch = Number(e.version.split('.')[2]);
    if (patch === 0 && e.kind !== 'baseline' && !e.lead) problems.push(`${at}: a minor or major release needs a lead`);
    const next = entries[i + 1];
    if (next && SEMVER.test(e.version) && SEMVER.test(next.version) && compareSemver(e.version, next.version) <= 0) {
      problems.push(`${at}: not above ${next.version}; the list must descend by version`);
    }
    if (next && e.kind !== 'foreign-tag' && next.kind !== 'foreign-tag' && e.date < next.date) {
      problems.push(`${at}: dated ${e.date}, earlier than the older ${next.version} (${next.date})`);
    }
    const text = [e.lead ?? '', ...e.body].join(' ');
    if (text.includes('!')) problems.push(`${at}: exclamation mark`);
    if (EMOJI.test(text)) problems.push(`${at}: emoji`);
    if (HYPE.test(text)) problems.push(`${at}: hype word "${HYPE.exec(text)?.[0]}"`);
    if (/ — | –|— |– /.test(text)) problems.push(`${at}: dash with a space around it`);
    if (e.lead && !/[.?]$/.test(e.lead)) problems.push(`${at}: lead must end with a full stop`);
  });
  return problems;
}

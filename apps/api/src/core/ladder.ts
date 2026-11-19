export interface Rung {
  readonly id: string;
  readonly stealth: boolean;
  readonly render: boolean;
  readonly fullBrowser: boolean;
  readonly entersOn: 'evidence' | 'block';
}

export const LADDER = [
  { id: 'plain', stealth: false, render: false, fullBrowser: false, entersOn: 'evidence' },
  { id: 'tls', stealth: false, render: false, fullBrowser: false, entersOn: 'evidence' },
  { id: 'browser', stealth: true, render: true, fullBrowser: true, entersOn: 'evidence' },
  { id: 'camoufox', stealth: true, render: true, fullBrowser: false, entersOn: 'block' },
  { id: 'real', stealth: true, render: true, fullBrowser: false, entersOn: 'block' },
] as const satisfies readonly Rung[];

export type Tier = (typeof LADDER)[number]['id'];

export const TIER_ORDER: readonly Tier[] = LADDER.map((rung) => rung.id);

const BY_ID = new Map<Tier, Rung>(LADDER.map((rung) => [rung.id, rung]));

export function rungOf(tier: Tier): Rung {
  return BY_ID.get(tier)!;
}

const tiersWhere = (pick: (rung: Rung) => boolean): ReadonlySet<Tier> =>
  new Set(LADDER.filter(pick).map((rung) => rung.id));

export const STEALTH_TIERS = tiersWhere((rung) => rung.stealth);
export const RENDER_TIERS = tiersWhere((rung) => rung.render);
export const TOP_TIER: Tier = TIER_ORDER[TIER_ORDER.length - 1]!;

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { OverviewClient } from '@/app/(app)/app/overview-client';

vi.mock('@/components/app/session-provider', () => ({ useAppSession: () => ({ apiKey: null }) }));
vi.mock('@/components/shared/ascii-fluid', () => ({ AsciiFluid: () => null }));
vi.mock('@/components/shared/ascii-fields', () => ({ AsciiNoise: () => null, AsciiOrbit: () => null }));
vi.mock('@/components/app/char-chart', () => ({ CharChart: () => null }));
vi.mock('@/components/app/connect-sheet', () => ({ ConnectSheet: () => null }));

afterEach(cleanup);

const endpoints = [
  { id: 'interact', name: 'Interact', tagline: 'Drive a browser session.', status: 'live' as const, route: '/interact' },
  { id: 'scrape', name: 'Scrape', tagline: 'One URL in, clean markdown out.', status: 'live' as const, route: '/scrape' },
];

describe('App overview', () => {
  it('S1: shows no browser-session count or Live badge, because the dashboard has no source for the count', () => {
    render(<OverviewClient endpoints={endpoints} welcome={false} />);
    expect(screen.queryAllByText(/active browsers/i)).toHaveLength(0);
    expect(screen.queryAllByText(/of 4/)).toHaveLength(0);
    expect(screen.queryAllByText('Live')).toHaveLength(0);
  });

  it('S2: the API key and agent cells fill the row, with no empty cell left where Active Browsers was', () => {
    render(<OverviewClient endpoints={endpoints} welcome={false} />);
    let row = screen.getByRole('heading', { name: 'API Key' });
    while (row.parentElement && !row.parentElement.className.includes('max-w-[1180px]')) row = row.parentElement;
    expect(row.querySelector('[class*="grid-cols"]')).toBeNull();
    expect(row.querySelector('[class*="divide-x"]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Agent Integrations' })).toBeTruthy();
    const cells = [...(row.firstElementChild as HTMLElement).children];
    expect(cells.length).toBeGreaterThan(1);
    for (const cell of cells) expect(cell.textContent, cell.className).not.toBe('');
  });
});

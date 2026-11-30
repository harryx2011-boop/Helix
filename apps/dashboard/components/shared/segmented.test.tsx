import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Search } from '@/components/icons/lucide';
import { Segmented } from './segmented';

afterEach(cleanup);

const items = [
  { id: 'search', label: 'Search', icon: Search },
  { id: 'map', label: 'Map', icon: Search },
];

describe('Segmented tab strip', () => {
  const renderStrip = () => render(<Segmented items={items} value="search" onChange={() => undefined} aria-label="Endpoint" />);

  it('S1: tab names are set in the sans face, not mono (mono is for code and changing numbers)', () => {
    renderStrip();
    for (const tab of screen.getAllByRole('tab')) expect(tab.className).not.toContain('font-mono');
  });

  it('S2: an inactive tab reads at the ink/72 step (7.4:1), not ink/56 (4.2:1)', () => {
    renderStrip();
    const inactive = screen.getByRole('tab', { name: 'Map' });
    expect(inactive.className).toContain('text-m-ink/72');
    expect(inactive.className).not.toContain('text-m-ink/56');
  });

  it('S3: on a phone every tab is 40 px tall and the icons step aside so the strip fits 390 px', () => {
    renderStrip();
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab.className).toContain('min-h-10');
      const icon = tab.querySelector('svg')?.getAttribute('class')?.split(' ') ?? [];
      expect(icon).toContain('hidden');
      expect(icon).toContain('sm:block');
    }
  });
});

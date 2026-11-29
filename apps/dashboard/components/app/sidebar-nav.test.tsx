import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SidebarNav } from './sidebar-nav';

vi.mock('next/navigation', () => ({
  usePathname: () => '/app',
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(cleanup);

describe('SidebarNav group headings', () => {
  it('S1: headings are sentence case in normal type, not small uppercase mono', () => {
    render(<SidebarNav selectedEndpoints={[]} collapsed={false} />);
    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(['Playground', 'Utilities', 'Instance', 'Account']);
    for (const h of headings) {
      expect(h.className).not.toMatch(/uppercase|font-mono|tracking-wide/);
    }
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CONNECT_CLIENTS } from '@/lib/connect';
import { ConnectSheet } from './connect-sheet';

function clipboard(write: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(write) }, configurable: true });
}

beforeEach(() => clipboard(() => Promise.resolve()));
afterEach(cleanup);

function open() {
  return render(<ConnectSheet open onOpenChange={() => {}} apiKey="helix-demo" />);
}

describe('ConnectSheet', () => {
  it('S1: every client panel sits in one grid cell, so the card keeps its tallest height on every tab', () => {
    open();
    const panels = screen.getAllByRole('tabpanel', { hidden: true });
    expect(panels).toHaveLength(CONNECT_CLIENTS.length);
    for (const panel of panels) {
      expect(panel.className).toMatch(/col-start-1/);
      expect(panel.className).toMatch(/row-start-1/);
    }
    const hidden = panels.filter((p) => p.getAttribute('data-state') === 'inactive');
    expect(hidden).toHaveLength(CONNECT_CLIENTS.length - 1);
    for (const panel of hidden) expect(panel.className).toMatch(/invisible/);
  });

  it('S2: long commands wrap instead of being cut at the card edge', () => {
    const { container } = open();
    const blocks = container.ownerDocument.querySelectorAll('pre');
    expect(blocks.length).toBeGreaterThan(0);
    for (const pre of blocks) expect(pre.className).toMatch(/whitespace-pre-wrap/);
  });

  it('S3: Copy says Copied after a copy and Copy failed when the clipboard is blocked', async () => {
    open();
    const button = screen.getAllByRole('button', { name: /^Copy .* MCP config$/ })[0]!;
    await act(async () => fireEvent.click(button));
    expect(screen.getAllByText('Copied').length).toBeGreaterThan(0);
    clipboard(() => Promise.reject(new Error('denied')));
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Copy CLI command' })[0]!));
    expect(screen.getAllByText('Copy failed').length).toBeGreaterThan(0);
  });

  it('S4: the three labels share one slot, so the button does not change width between states', () => {
    open();
    const button = screen.getAllByRole('button', { name: 'Copy CLI command' })[0]!;
    for (const word of ['Copy', 'Copied', 'Copy failed']) {
      const label = [...button.querySelectorAll('span')].find((s) => s.textContent === word);
      expect(label, word).toBeTruthy();
      expect(label!.className).toMatch(/col-start-1/);
    }
  });
});

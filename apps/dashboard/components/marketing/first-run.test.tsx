import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FirstRun } from './first-run';

const STEPS = ['git clone repo', 'cd Helix', 'run it'] as const;

function clipboard(write: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(write) }, configurable: true });
}

const caption = (root: HTMLElement) => root.querySelector('[data-caption]')?.textContent ?? '';

beforeEach(() => clipboard(() => Promise.resolve()));
afterEach(cleanup);

describe('FirstRun', () => {
  it('S1: copying a step marks it and reports progress', async () => {
    render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy step 2')));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('cd Helix');
    expect(screen.getByText('Copied 1 of 3 steps.')).toBeTruthy();
  });

  it('S2: copying every step reaches the complete state, and start over clears it', async () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    for (let i = 1; i <= STEPS.length; i++) await act(async () => fireEvent.click(screen.getByLabelText(`Copy step ${i}`)));
    expect(caption(container)).toMatch(/steps copied/);
    await act(async () => fireEvent.click(screen.getByLabelText('Start over')));
    expect(caption(container)).not.toMatch(/steps copied/);
  });

  it('S3: the panel copy button marks all steps done', async () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy code')));
    expect(caption(container)).toMatch(/steps copied/);
  });

  it('S4: a blocked clipboard shows a failure with the manual route and counts nothing', async () => {
    clipboard(() => Promise.reject(new Error('denied')));
    const { container } = render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy step 1')));
    expect(caption(container)).toMatch(/clipboard is blocked/);
    expect(screen.queryByText(/Copied 1 of/)).toBeNull();
  });

  it('S5: every control has a title equal to its aria-label', () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    for (const el of container.querySelectorAll('button[aria-label]')) expect(el.getAttribute('title')).toBe(el.getAttribute('aria-label'));
  });

  it('S6: the finished caption says copied, not run, and counts the steps', async () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy code')));
    expect(caption(container)).toBe('All 3 steps copied. Paste and run them in order, then open the link the last one prints.');
  });

  it('S7: the caption row reserves room for its longest text, so nothing below it moves', () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    const sizers = container.querySelectorAll('[data-caption-sizer]');
    const texts = [...sizers].map((el) => el.textContent);
    expect(texts.some((t) => /clipboard is blocked/.test(t ?? ''))).toBe(true);
    expect(texts.some((t) => /steps copied/.test(t ?? ''))).toBe(true);
    for (const el of sizers) expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('S8: each copy button is at least 40 px square on a phone', () => {
    render(<FirstRun steps={STEPS} />);
    for (const name of ['Copy step 1', 'Start over']) {
      const cls = screen.getByLabelText(name).className;
      expect(cls.split(' ')).toContain('h-10');
      expect(cls.split(' ')).toContain('w-10');
    }
  });
});

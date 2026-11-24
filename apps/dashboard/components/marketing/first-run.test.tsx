import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FirstRun } from './first-run';

const STEPS = ['git clone repo', 'cd Helix', 'run it'] as const;

function clipboard(write: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(write) }, configurable: true });
}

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
    render(<FirstRun steps={STEPS} />);
    for (let i = 1; i <= STEPS.length; i++) await act(async () => fireEvent.click(screen.getByLabelText(`Copy step ${i}`)));
    expect(screen.getByText(/All steps copied/)).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByLabelText('Start over')));
    expect(screen.queryByText(/All steps copied/)).toBeNull();
  });

  it('S3: the panel copy button marks all steps done', async () => {
    render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy code')));
    expect(screen.getByText(/All steps copied/)).toBeTruthy();
  });

  it('S4: a blocked clipboard shows a failure with the manual route and counts nothing', async () => {
    clipboard(() => Promise.reject(new Error('denied')));
    render(<FirstRun steps={STEPS} />);
    await act(async () => fireEvent.click(screen.getByLabelText('Copy step 1')));
    expect(screen.getByText(/clipboard is blocked/)).toBeTruthy();
    expect(screen.queryByText(/Copied 1 of/)).toBeNull();
  });

  it('S5: every control has a title equal to its aria-label', () => {
    const { container } = render(<FirstRun steps={STEPS} />);
    for (const el of container.querySelectorAll('button[aria-label]')) expect(el.getAttribute('title')).toBe(el.getAttribute('aria-label'));
  });
});

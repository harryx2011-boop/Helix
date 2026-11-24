import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LocalSetupOffer } from './local-setup-offer';

function clipboard(write: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(write) }, configurable: true });
}

afterEach(cleanup);

describe('LocalSetupOffer', () => {
  it('S1: names Claude Code, Codex and Cursor as examples of a coding agent', () => {
    clipboard(() => Promise.resolve());
    render(<LocalSetupOffer />);
    expect(screen.getByText(/your coding agent, such as Claude Code, Codex or Cursor/)).toBeTruthy();
  });

  it('S2: a blocked clipboard keeps the prompt on screen to copy by hand', async () => {
    clipboard(() => Promise.reject(new Error('denied')));
    render(<LocalSetupOffer />);
    await act(async () => fireEvent.click(screen.getByRole('button')));
    expect(screen.getByText(/clipboard is blocked/)).toBeTruthy();
    expect((screen.getByLabelText('Setup prompt') as HTMLTextAreaElement).value.length).toBeGreaterThan(20);
  });
});

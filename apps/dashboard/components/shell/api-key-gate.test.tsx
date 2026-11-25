import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ApiKeyProvider } from './api-key-provider';
import { ApiKeyGate } from './api-key-gate';

vi.mock('@/components/shared/ascii-fields', () => ({ AsciiNoise: () => null }));

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount() {
  return render(
    <ApiKeyProvider>
      <ApiKeyGate>
        <p>app is open</p>
      </ApiKeyGate>
    </ApiKeyProvider>,
  );
}

describe('ApiKeyGate', () => {
  it('S1: Connect stays disabled until a key is typed', async () => {
    mount();
    await act(async () => {});
    const button = screen.getByRole('button', { name: /connect/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'helix-abc' } });
    expect(button.disabled).toBe(false);
  });

  it('S2: submitting shows Connected first, then opens the app and stores the key', async () => {
    mount();
    await act(async () => {});
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: ' helix-abc ' } });
    fireEvent.submit(screen.getByLabelText('API key').closest('form')!);
    expect(screen.queryByText('app is open')).toBeNull();
    expect(screen.getByText('Connected. Opening the app.')).toBeTruthy();
    expect(window.localStorage.getItem('helix.apiKey')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('app is open')).toBeTruthy();
    expect(window.localStorage.getItem('helix.apiKey')).toBe('helix-abc');
  });

  it('S3: a second submit while connecting does nothing extra', async () => {
    mount();
    await act(async () => {});
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'helix-abc' } });
    const form = screen.getByLabelText('API key').closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(window.localStorage.getItem('helix.apiKey')).toBe('helix-abc');
  });
});

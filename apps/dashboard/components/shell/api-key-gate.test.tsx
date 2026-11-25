import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { KeyCheck } from '@/lib/key-check';
import { ApiKeyProvider } from './api-key-provider';
import { ApiKeyGate } from './api-key-gate';

const checkApiKey = vi.fn<(key: string) => Promise<KeyCheck>>();
vi.mock('@/lib/key-check', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/key-check')>()),
  checkApiKey: (key: string) => checkApiKey(key),
}));

beforeEach(() => {
  window.localStorage.clear();
  checkApiKey.mockReset();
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

async function typeKey(value: string) {
  await act(async () => {});
  fireEvent.change(screen.getByLabelText('API key'), { target: { value } });
  return screen.getByLabelText('API key').closest('form')!;
}

function deferred() {
  let settle!: (value: KeyCheck) => void;
  const promise = new Promise<KeyCheck>((resolve) => (settle = resolve));
  return { promise, settle };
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

  it('S2: while the key is being checked it says so, and says Connected only after the check passes', async () => {
    const check = deferred();
    checkApiKey.mockReturnValue(check.promise);
    mount();
    const form = await typeKey(' helix-abc ');
    fireEvent.submit(form);
    expect(checkApiKey).toHaveBeenCalledWith('helix-abc');
    expect(screen.getByText('Checking the key.')).toBeTruthy();
    expect(screen.queryByText(/Connected\. Opening/)).toBeNull();
    expect((screen.getByLabelText('API key') as HTMLInputElement).readOnly).toBe(true);
    expect(window.localStorage.getItem('helix.apiKey')).toBeNull();

    await act(async () => check.settle({ ok: true }));
    expect(screen.getByText('Connected. Opening the app.')).toBeTruthy();
    expect(window.localStorage.getItem('helix.apiKey')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('app is open')).toBeTruthy();
    expect(window.localStorage.getItem('helix.apiKey')).toBe('helix-abc');
  });

  it('S3: a second submit while checking does nothing extra', async () => {
    checkApiKey.mockReturnValue(new Promise(() => {}));
    mount();
    const form = await typeKey('helix-abc');
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(checkApiKey).toHaveBeenCalledTimes(1);
  });

  it('S4: a rejected key says so in plain words, keeps the text and the focus, and stores nothing', async () => {
    checkApiKey.mockResolvedValue({ ok: false, reason: 'rejected' });
    mount();
    const form = await typeKey('helix-wrong');
    await act(async () => {
      fireEvent.submit(form);
    });
    const input = screen.getByLabelText('API key') as HTMLInputElement;
    expect(screen.getByRole('alert').textContent).toBe('That key was not accepted. Check it and try again.');
    expect(input.value).toBe('helix-wrong');
    expect(input.readOnly).toBe(false);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByText(/Connected\. Opening/)).toBeNull();
    expect(screen.getByText('Connected').getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByText('app is open')).toBeNull();
    expect(window.localStorage.getItem('helix.apiKey')).toBeNull();
  });

  it('S5: no answer from Helix is reported as offline, not as a bad key', async () => {
    checkApiKey.mockResolvedValue({ ok: false, reason: 'offline' });
    mount();
    const form = await typeKey('helix-abc');
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(screen.getByRole('alert').textContent).toMatch(/did not answer/);
    expect(screen.getByRole('alert').textContent).not.toMatch(/not accepted/);
  });

  it('S6: editing the key clears the error, and the key can be sent again', async () => {
    checkApiKey.mockResolvedValueOnce({ ok: false, reason: 'rejected' }).mockResolvedValueOnce({ ok: true });
    mount();
    const form = await typeKey('helix-wrong');
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(screen.queryByRole('alert')).not.toBeNull();
    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'helix-right' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => {
      fireEvent.submit(form);
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('app is open')).toBeTruthy();
    expect(window.localStorage.getItem('helix.apiKey')).toBe('helix-right');
  });

  it('S7: the screen no longer talks about bearer tokens', async () => {
    mount();
    await act(async () => {});
    expect(document.body.textContent).not.toMatch(/bearer/i);
  });
});

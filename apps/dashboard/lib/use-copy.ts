'use client';

import * as React from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';

const COPIED_MS = 1600;

export function useCopy() {
  const [state, setState] = React.useState<CopyState>('idle');
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  React.useEffect(() => () => clearTimeout(timer.current), []);

  const copy = React.useCallback(async (text: string): Promise<boolean> => {
    clearTimeout(timer.current);
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
    }
    setState(ok ? 'copied' : 'failed');
    if (ok) timer.current = setTimeout(() => setState('idle'), COPIED_MS);
    return ok;
  }, []);

  return { state, copy };
}

'use client';

import * as React from 'react';
import { useApiKey } from './api-key-provider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2 } from '@/components/icons/lucide';
import { DrawnCheck } from '@/components/shared/drawn-check';
import { checkApiKey, KEY_CHECK_MESSAGE, type KeyCheckFailure } from '@/lib/key-check';
import { cn } from '@/lib/utils';

const CONNECTED_MS = 450;

type Phase = 'idle' | 'checking' | 'connected';

const LIVE_TEXT: Record<Phase, string> = {
  idle: '',
  checking: 'Checking the key.',
  connected: 'Connected. Opening the app.',
};

function Slot({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  return (
    <span
      aria-hidden={!shown}
      className={cn(
        'col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-[opacity,filter] duration-150 ease-out-strong motion-reduce:transition-none',
        !shown && 'opacity-0 blur-[2px]',
      )}
    >
      {children}
    </span>
  );
}

export function ApiKeyGate({ children }: { children: React.ReactNode }) {
  const { apiKey, setApiKey } = useApiKey();
  const [draft, setDraft] = React.useState('');
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [failure, setFailure] = React.useState<KeyCheckFailure | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const timer = React.useRef<number | undefined>(undefined);
  const request = React.useRef<AbortController | undefined>(undefined);

  React.useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );
  React.useEffect(() => {
    if (failure) inputRef.current?.focus();
  }, [failure]);

  if (apiKey) return <>{children}</>;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length === 0 || phase !== 'idle') return;
    setFailure(null);
    setPhase('checking');
    const controller = new AbortController();
    request.current = controller;
    const result = await checkApiKey(trimmed, undefined, controller.signal);
    if (controller.signal.aborted) return;
    if (!result.ok) {
      setPhase('idle');
      setFailure(result.reason);
      return;
    }
    setPhase('connected');
    timer.current = window.setTimeout(() => setApiKey(trimmed), CONNECTED_MS);
  };

  return (
    <Dialog open>
      <DialogContent
        className="[&>button]:hidden"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Connect to Your Helix Instance</DialogTitle>
          <DialogDescription>
            Paste an API key from this instance. It stays in this browser and is only sent to your own Helix, never to anyone else.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="api-key">API key</Label>
            <Input
              ref={inputRef}
              id="api-key"
              placeholder="helix-..."
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setFailure(null);
              }}
              readOnly={phase !== 'idle'}
              aria-invalid={failure ? true : undefined}
              aria-describedby="api-key-note"
              className="aria-[invalid=true]:border-destructive"
              autoFocus
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <div id="api-key-note" className="grid text-xs leading-relaxed">
            <p className={cn('col-start-1 row-start-1 text-muted-foreground', failure && 'invisible')}>
              No key yet? Use the <code>HELIX_BOOTSTRAP_KEY</code> value from your instance&apos;s .env file.
            </p>
            {failure && (
              <p role="alert" className="col-start-1 row-start-1 text-destructive">
                {KEY_CHECK_MESSAGE[failure]}
              </p>
            )}
          </div>
          <Button
            type="submit"
            disabled={draft.trim().length === 0}
            aria-disabled={phase !== 'idle' || undefined}
            className="transition-[background-color,transform] duration-150 ease-out active:scale-[0.97]"
          >
            <span className="grid">
              <Slot shown={phase === 'idle'}>Connect</Slot>
              <Slot shown={phase === 'checking'}>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
                Checking key
              </Slot>
              <Slot shown={phase === 'connected'}>
                <DrawnCheck drawn={phase === 'connected'} className="h-4 w-4 shrink-0" />
                Connected
              </Slot>
            </span>
          </Button>
          <span aria-live="polite" className="sr-only">
            {LIVE_TEXT[phase]}
          </span>
        </form>
      </DialogContent>
    </Dialog>
  );
}

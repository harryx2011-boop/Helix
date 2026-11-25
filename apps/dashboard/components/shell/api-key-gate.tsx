'use client';

import * as React from 'react';
import { useApiKey } from './api-key-provider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AsciiNoise } from '@/components/shared/ascii-fields';
import { DrawnCheck } from '@/components/shared/drawn-check';
import { cn } from '@/lib/utils';

const CONNECTED_MS = 450;

export function ApiKeyGate({ children }: { children: React.ReactNode }) {
  const { apiKey, setApiKey } = useApiKey();
  const [draft, setDraft] = React.useState('');
  const [connected, setConnected] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  if (apiKey) return <>{children}</>;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length === 0 || connected) return;
    setConnected(true);
    timer.current = window.setTimeout(() => setApiKey(trimmed), CONNECTED_MS);
  };

  return (
    <Dialog open>
      <DialogContent
        className="[&>button]:hidden"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-card">
          <AsciiNoise
            cols={70}
            rows={8}
            seed={14}
            tone="app"
            className="absolute left-1/2 top-6 hidden -translate-x-1/2 opacity-40 sm:block [mask-image:radial-gradient(ellipse_at_center,transparent_22%,black_50%,transparent_80%)]"
          />
        </div>
        <DialogHeader>
          <DialogTitle>Connect to Your Helix Instance</DialogTitle>
          <DialogDescription>
            Paste an API key created on this instance. It is stored only in this
            browser&apos;s local storage and sent as a bearer token with every
            request — never to any third party.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="api-key">API key</Label>
            <Input
              id="api-key"
              placeholder="helix-..."
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              readOnly={connected}
              autoFocus
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            No key yet? Any key minted with <code>HELIX_BOOTSTRAP_KEY</code> or
            through the Keys screen on this instance will work here.
          </p>
          <Button
            type="submit"
            disabled={draft.trim().length === 0}
            aria-disabled={connected || undefined}
            className="transition-[background-color,transform] duration-150 ease-out active:scale-[0.97]"
          >
            <span className="grid">
              <span
                aria-hidden={connected}
                className={cn(
                  'col-start-1 row-start-1 transition-[opacity,transform,filter] duration-150 ease-out-strong',
                  connected && 'translate-y-1 opacity-0 blur-[2px]',
                )}
              >
                Connect
              </span>
              <span
                aria-hidden={!connected}
                className={cn(
                  'col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-[opacity,transform,filter] duration-150 ease-out-strong',
                  !connected && '-translate-y-1 opacity-0 blur-[2px]',
                )}
              >
                <DrawnCheck drawn={connected} className="h-4 w-4 shrink-0" />
                Connected
              </span>
            </span>
          </Button>
          <span aria-live="polite" className="sr-only">
            {connected ? 'Connected. Opening the app.' : ''}
          </span>
        </form>
      </DialogContent>
    </Dialog>
  );
}

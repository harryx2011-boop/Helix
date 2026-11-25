'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { CopyGlyph } from '@/components/shared/copy-glyph';
import { useCopy, type CopyState } from '@/lib/use-copy';
import { cn } from '@/lib/utils';
import { MCP_URL, SITE_URL } from '@/lib/mode';
import { CONNECT_CLIENTS, cliInitCommand, mcpSnippet, type ConnectClient } from '@/lib/connect';

const COPY_WORDS: Record<CopyState, string> = { idle: 'Copy', copied: 'Copied', failed: 'Copy failed' };

function CopyButton({ text, label }: { text: string; label: string }) {
  const { state, copy } = useCopy();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => void copy(text)}
      className="gap-1.5 text-xs transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97]"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
    >
      <CopyGlyph state={state} className="h-3.5 w-3.5" />
      <span className="grid" aria-live="polite">
        {(Object.keys(COPY_WORDS) as CopyState[]).map((key) => (
          <span
            key={key}
            aria-hidden={state !== key}
            className={cn(
              'col-start-1 row-start-1 whitespace-nowrap text-left transition-[opacity,filter] duration-150 ease-out-strong motion-reduce:transition-none',
              state !== key && 'opacity-0 blur-[2px]',
            )}
          >
            {COPY_WORDS[key]}
          </span>
        ))}
      </span>
    </Button>
  );
}

function CodeBlock({ lines }: { lines: string[] }) {
  return (
    <pre className="whitespace-pre-wrap break-words rounded-card border border-border bg-secondary/40 p-3 font-mono text-xs leading-relaxed text-foreground">
      {lines.join('\n')}
    </pre>
  );
}

function ClientPanel({ client, apiKey }: { client: ConnectClient; apiKey: string }) {
  const snippet = mcpSnippet(client, { apiKey, mcpUrl: MCP_URL });
  const cli = cliInitCommand({ apiKey, mcpUrl: MCP_URL, siteUrl: SITE_URL });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="min-w-0 break-all text-xs text-muted-foreground">
            MCP · {client} · {snippet.target}
          </span>
          <CopyButton text={snippet.lines.join('\n')} label={`${client} MCP config`} />
        </div>
        <CodeBlock lines={snippet.lines} />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="min-w-0 text-xs text-muted-foreground">CLI · writes the same, plus SKILL.md</span>
          <CopyButton text={cli} label="CLI command" />
        </div>
        <CodeBlock lines={[cli]} />
      </div>
    </div>
  );
}

export function ConnectSheet({ open, onOpenChange, apiKey }: { open: boolean; onOpenChange: (open: boolean) => void; apiKey: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Set Up an Agent</DialogTitle>
          <DialogDescription>Connect an agent harness to Helix over MCP, or let the CLI write the config for every harness it finds.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={CONNECT_CLIENTS[0]} className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-card sm:grid-cols-5 sm:rounded-pill">
            {CONNECT_CLIENTS.map((c) => (
              <TabsTrigger key={c} value={c} className="rounded-pill text-xs">
                {c}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="grid">
            {CONNECT_CLIENTS.map((c) => (
              <TabsContent
                key={c}
                value={c}
                forceMount
                className="col-start-1 row-start-1 mt-0 pt-3 data-[state=inactive]:invisible"
              >
                <ClientPanel client={c} apiKey={apiKey} />
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

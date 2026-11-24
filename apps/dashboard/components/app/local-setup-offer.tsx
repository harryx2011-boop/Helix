'use client';

import { Terminal } from '@/components/icons/lucide';
import { CopyGlyph } from '@/components/shared/copy-glyph';
import { Button } from '@/components/ui/button';
import { setupPrompt } from '@/lib/setup-prompt';
import { useCopy, type CopyState } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

const LABELS: Record<CopyState, string> = {
  idle: 'Copy setup prompt',
  copied: 'Copied',
  failed: 'Try copying again',
};

export function LocalSetupOffer({ className }: { className?: string }) {
  const { state, copy } = useCopy();
  const prompt = setupPrompt();

  return (
    <div className={cn('flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-card p-4', className)}>
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[var(--radius)] bg-secondary"
          aria-hidden
        >
          <Terminal className="size-4 text-muted-foreground" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-medium text-foreground">Want this set up for you?</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Copy one prompt into your coding agent, such as Claude Code, Codex or Cursor. It installs the Helix skill,
            wires your key from your own shell without printing it, and runs a smoke test.
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit gap-1.5 transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97]"
        onClick={() => void copy(prompt)}
      >
        <CopyGlyph state={state} />
        <span className="grid">
          {(Object.keys(LABELS) as CopyState[]).map((key) => (
            <span
              key={key}
              aria-hidden={state !== key}
              className={cn(
                'col-start-1 row-start-1 whitespace-nowrap transition-[opacity,transform,filter] duration-150 ease-out-strong',
                state !== key && 'translate-y-1 opacity-0 blur-[2px]',
              )}
            >
              {LABELS[key]}
            </span>
          ))}
        </span>
      </Button>

      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out-strong',
          state === 'failed' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <p className="pb-2 text-sm text-muted-foreground">The clipboard is blocked here. Select the prompt and copy it by hand.</p>
          <textarea
            readOnly
            tabIndex={state === 'failed' ? 0 : -1}
            aria-label="Setup prompt"
            value={prompt}
            rows={4}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full resize-none rounded-[var(--radius)] border border-border bg-secondary/40 p-2 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      <span aria-live="polite" className="sr-only">
        {state === 'copied' ? 'Setup prompt copied to your clipboard.' : state === 'failed' ? 'Copy failed. The prompt is shown below to copy by hand.' : ''}
      </span>
    </div>
  );
}

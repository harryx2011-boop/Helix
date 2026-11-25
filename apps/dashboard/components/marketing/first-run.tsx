'use client';

import * as React from 'react';
import { RotateCcw } from '@/components/icons/lucide';
import { CodePanel } from '@/components/shared/code-panel';
import { CopyGlyph } from '@/components/shared/copy-glyph';
import { DrawnCheck } from '@/components/shared/drawn-check';
import { useCopy } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

type Status = 'idle' | 'progress' | 'complete' | 'failed';

function statusText(status: Status, done: number, total: number): string {
  if (status === 'failed') return 'The clipboard is blocked here. Select a line and press Ctrl+C, or try its button again.';
  if (status === 'complete') return `All ${total} steps copied. Paste and run them in order, then open the link the last one prints.`;
  if (status === 'progress') return `Copied ${done} of ${total} steps.`;
  return '';
}

export function FirstRun({ steps }: { steps: readonly string[] }) {
  const { state, copy } = useCopy();
  const [done, setDone] = React.useState<ReadonlySet<number>>(new Set());
  const [last, setLast] = React.useState<number | null>(null);

  const complete = done.size === steps.length;
  const next = complete ? -1 : steps.findIndex((_, i) => !done.has(i));
  const status: Status = state === 'failed' ? 'failed' : complete ? 'complete' : done.size > 0 ? 'progress' : 'idle';

  const copyStep = async (index: number) => {
    setLast(index);
    const ok = await copy(steps[index] ?? '');
    if (ok) setDone((prev) => new Set(prev).add(index));
  };

  const copyAll = () => setDone(new Set(steps.keys()));

  return (
    <div>
      <CodePanel chrome="terminal" label="Helix — first run" copyText={steps.join('\n')} onCopied={copyAll}>
        <ol className="-mx-2 flex flex-col gap-0.5 font-mono text-[12px] leading-relaxed sm:text-[13px]">
          {steps.map((line, i) => {
            const isDone = done.has(i);
            const label = `Copy step ${i + 1}`;
            return (
              <li
                key={line}
                className={cn(
                  'flex items-center gap-2 rounded-card px-2 py-1 transition-colors duration-150 ease-out sm:items-start',
                  i === next && 'bg-white/[0.06]',
                )}
              >
                <span className="relative h-4 w-4 shrink-0 select-none text-muted-foreground sm:mt-[3px]" aria-hidden>
                  <span className={cn('absolute inset-0 text-center transition-opacity duration-150 ease-out', isDone && 'opacity-0')}>&gt;</span>
                  <span className={cn('absolute inset-0 transition-opacity duration-150 ease-out', !isDone && 'opacity-0')}>
                    <DrawnCheck drawn={isDone} />
                  </span>
                </span>
                <code className={cn('min-w-0 flex-1 whitespace-pre-wrap break-words transition-colors duration-150 ease-out', isDone && 'text-muted-foreground')}>
                  {line}
                </code>
                <button
                  type="button"
                  onClick={() => void copyStep(i)}
                  aria-label={label}
                  title={label}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card text-muted-foreground sm:h-7 sm:w-7 transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.06] hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40"
                >
                  <CopyGlyph state={last === i ? state : 'idle'} className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ol>
      </CodePanel>

      <div className="mt-3 flex items-center justify-between gap-3 text-[14px] text-m-ink/72" aria-live="polite">
        <div className="grid min-w-0 flex-1">
          {(['failed', 'complete'] as const).map((size) => (
            <p key={size} aria-hidden data-caption-sizer className="invisible col-start-1 row-start-1">
              {statusText(size, 0, steps.length)}
            </p>
          ))}
          <p
            key={status}
            data-caption
            className={cn('col-start-1 row-start-1', status !== 'idle' && 'animate-text-swap-in', status === 'failed' && 'text-destructive')}
          >
            {statusText(status, done.size, steps.length)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDone(new Set())}
          aria-label="Start over"
          title="Start over"
          tabIndex={done.size > 0 ? 0 : -1}
          className={cn(
            '-mr-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-card text-m-ink/56 sm:mr-0 sm:h-6 sm:w-6 transition-[opacity,color] duration-150 ease-out hover:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40',
            done.size === 0 && 'pointer-events-none opacity-0',
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

'use client';

import * as React from 'react';
import { RotateCcw } from '@/components/icons/lucide';
import { CodePanel } from '@/components/shared/code-panel';
import { CopyGlyph } from '@/components/shared/copy-glyph';
import { useCopy } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

type Status = 'idle' | 'progress' | 'complete' | 'failed';

function DrawnCheck({ drawn }: { drawn: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 shrink-0 text-success" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M5 13l4 4L19 7"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={drawn ? 0 : 1}
        className="transition-[stroke-dashoffset] duration-300 ease-out-strong"
      />
    </svg>
  );
}

function statusText(status: Status, done: number, total: number): string {
  if (status === 'failed') return 'The clipboard is blocked here. Select a line and press Ctrl+C, or try its button again.';
  if (status === 'complete') return 'All steps copied. Run the last one, then open the link it prints.';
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
        <ol className="-mx-2 flex flex-col gap-0.5 font-mono text-[11px] leading-relaxed sm:text-[13px]">
          {steps.map((line, i) => {
            const isDone = done.has(i);
            const label = `Copy step ${i + 1}`;
            return (
              <li
                key={line}
                className={cn(
                  'flex items-start gap-2 rounded-card px-2 py-1 transition-colors duration-150 ease-out',
                  i === next && 'bg-white/[0.06]',
                )}
              >
                <span className="relative mt-[3px] h-4 w-4 shrink-0 select-none text-muted-foreground" aria-hidden>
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
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-card text-muted-foreground transition-[color,background-color,transform] duration-150 ease-out hover:bg-white/[0.06] hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40"
                >
                  <CopyGlyph state={last === i ? state : 'idle'} className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ol>
      </CodePanel>

      <div className="mt-3 flex min-h-6 items-center justify-between gap-3 text-[14px] text-m-ink/72" aria-live="polite">
        <p key={status} className={cn('min-w-0', status !== 'idle' && 'animate-text-swap-in', status === 'failed' && 'text-destructive')}>
          {statusText(status, done.size, steps.length)}
        </p>
        <button
          type="button"
          onClick={() => setDone(new Set())}
          aria-label="Start over"
          title="Start over"
          tabIndex={done.size > 0 ? 0 : -1}
          className={cn(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-card text-m-ink/56 transition-[opacity,color] duration-150 ease-out hover:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40',
            done.size === 0 && 'pointer-events-none opacity-0',
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

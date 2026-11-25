'use client';

import * as React from 'react';
import { COPY_LABEL, CopyGlyph } from '@/components/shared/copy-glyph';
import { useCopy } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

interface CodePanelProps {
  chrome: 'browser' | 'terminal';
  label?: string;
  tabs?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  copyText?: string;
  onCopied?: () => void;
  lines?: number;
}

const CodePanelToneContext = React.createContext(false);

const PATH_LABEL = /^~?\/(?:.*\/)?([^/]+)$/;

export function CodePanel({ chrome, label, tabs, children, className, copyText, onCopied, lines }: CodePanelProps) {
  const { state, copy } = useCopy();
  const isTerminal = chrome === 'terminal';
  const fileName = label ? PATH_LABEL.exec(label)?.[1] : undefined;

  async function handleCopy() {
    if (!copyText) return;
    if (await copy(copyText)) onCopied?.();
  }

  return (
    <div
      className={cn(
        'w-full min-w-0 max-w-full overflow-hidden rounded-panel shadow-card',
        isTerminal ? 'dark bg-background text-foreground' : 'bg-m-surface',
        className,
      )}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-2 border-b px-4 py-2.5',
          isTerminal ? 'border-border' : 'border-m-border-faint',
        )}
      >
        <span className="flex gap-1.5">
          <span className={cn('h-2.5 w-2.5 rounded-full', isTerminal ? 'bg-white/15' : 'bg-m-ink/12')} />
          <span className={cn('h-2.5 w-2.5 rounded-full', isTerminal ? 'bg-white/15' : 'bg-m-ink/12')} />
          <span className={cn('h-2.5 w-2.5 rounded-full', isTerminal ? 'bg-white/15' : 'bg-m-ink/12')} />
        </span>
        {label && (
          <span
            className={cn(
              'flex-1 truncate rounded-card px-2 py-0.5 text-center font-mono text-[12px]',
              isTerminal ? 'text-muted-foreground' : 'bg-m-bg text-m-ink/56',
            )}
          >
            {fileName ? (
              <>
                <span className="sm:hidden">{fileName}</span>
                <span className="hidden sm:inline">{label}</span>
              </>
            ) : (
              label
            )}
          </span>
        )}
        {tabs && <div className="ml-auto flex items-center gap-1">{tabs}</div>}
        {copyText && (
          <button
            type="button"
            onClick={handleCopy}
            aria-label={COPY_LABEL[state]}
            title={COPY_LABEL[state]}
            className={cn(
              'ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-card transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40',
              isTerminal ? 'text-muted-foreground hover:bg-white/[0.06] hover:text-foreground' : 'text-m-ink/40 hover:bg-m-ink/[0.039] hover:text-m-ink',
            )}
          >
            <CopyGlyph state={state} className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="flex w-full min-w-0 max-w-full px-4 py-4">
        {lines ? (
          <ol
            aria-hidden="true"
            className={cn(
              'mr-4 hidden shrink-0 select-none text-right font-mono text-[13px] leading-relaxed sm:block',
              isTerminal ? 'text-white/40' : 'text-m-ink/40',
            )}
          >
            {Array.from({ length: lines }, (_, i) => (
              <li key={i}>{i + 1}</li>
            ))}
          </ol>
        ) : null}
        <div className="min-w-0 flex-1 overflow-x-auto">
          <CodePanelToneContext.Provider value={isTerminal}>{children}</CodePanelToneContext.Provider>
        </div>
      </div>
    </div>
  );
}

const TOKEN_CLASS_LIGHT: Record<'key' | 'string' | 'punct' | 'plain', string> = {
  key: 'text-m-ink',
  string: 'text-violet',
  punct: 'text-m-ink/40',
  plain: 'text-m-ink',
};

const TOKEN_CLASS_DARK: Record<'key' | 'string' | 'punct' | 'plain', string> = {
  key: 'text-foreground',
  string: 'text-primary',
  punct: 'text-muted-foreground',
  plain: 'text-foreground',
};

export function CodeToken({ kind, children }: { kind: keyof typeof TOKEN_CLASS_LIGHT; children: React.ReactNode }) {
  const isTerminal = React.useContext(CodePanelToneContext);
  const cls = isTerminal ? TOKEN_CLASS_DARK[kind] : TOKEN_CLASS_LIGHT[kind];
  return <span className={cls}>{children}</span>;
}

export function CodeBlock({ children, dark }: { children: string; className?: string; dark?: boolean }) {
  return (
    <pre
      className={cn(
        'whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed sm:whitespace-pre sm:break-normal',
        dark ? 'text-foreground' : 'text-m-ink',
      )}
    >
      {children}
    </pre>
  );
}

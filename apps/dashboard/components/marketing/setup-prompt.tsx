'use client';

import Image from 'next/image';
import { ChevronDown, ExternalLink, FileText } from 'lucide-react';
import { CopyGlyph } from '@/components/shared/copy-glyph';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { MCP_URL } from '@/lib/mode';
import { SKILL_MD_PATH, setupPrompt } from '@/lib/setup-prompt';
import { useCopy, type CopyState } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

const OPEN_LABEL = 'Open Helix in your coding agent';
const COPY_LABELS: Record<CopyState, string> = {
  idle: 'Copy setup prompt',
  copied: 'Copied',
  failed: 'Try copying again',
};

interface AgentTarget {
  id: 'claude-code' | 'codex' | 'cursor';
  label: string;
  mark?: string;
  href: string;
  copiesPrompt: boolean;
}

function cursorInstallLink(): string {
  const config = { url: MCP_URL, headers: { Authorization: 'Bearer helix-YOUR_KEY' } };
  const encoded = typeof window === 'undefined' ? '' : window.btoa(JSON.stringify(config));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=helix&config=${encoded}`;
}

const TARGETS: readonly AgentTarget[] = [
  { id: 'claude-code', label: 'Claude Code', mark: '/agents/claude-code.png', href: '/docs/agents', copiesPrompt: true },
  { id: 'codex', label: 'Codex', href: '/docs/agents', copiesPrompt: true },
  { id: 'cursor', label: 'Cursor', mark: '/agents/cursor.png', href: '', copiesPrompt: false },
];

const MARKED = TARGETS.filter((t) => t.mark);

export function SetupPrompt({ className }: { className?: string }) {
  const { state, copy } = useCopy();

  const open = async (target: AgentTarget) => {
    const href = target.id === 'cursor' ? cursorInstallLink() : target.href;
    if (target.copiesPrompt) await copy(setupPrompt());
    window.open(href, target.href.startsWith('/') ? '_self' : '_blank', 'noopener');
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={0}>
      <div
        className={cn(
          'inline-flex h-10 items-stretch overflow-hidden rounded-pill border border-m-border-muted bg-m-surface text-[14px] font-medium text-m-ink shadow-card-sm',
          className,
        )}
      >
        <button
          type="button"
          onClick={() => void copy(setupPrompt())}
          className="flex items-center gap-2 pl-4 pr-3.5 transition-[background-color,transform] duration-150 ease-out hover:bg-m-ink/[0.039] active:scale-[0.97] active:bg-m-ink/[0.059] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet/40"
        >
          <CopyGlyph state={state} />
          <span className="grid" aria-live="polite">
            {(Object.keys(COPY_LABELS) as CopyState[]).map((key) => (
              <span
                key={key}
                aria-hidden={state !== key}
                className={cn(
                  'col-start-1 row-start-1 whitespace-nowrap transition-opacity ease-out-strong motion-reduce:transition-none',
                  state === key ? 'delay-75 duration-150 motion-reduce:delay-0' : 'opacity-0 duration-75',
                )}
              >
                {COPY_LABELS[key]}
              </span>
            ))}
          </span>
        </button>

        <span className="my-2 w-px bg-m-border-muted" aria-hidden />

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={OPEN_LABEL}
                  className="group flex items-center gap-1.5 pl-3 pr-3 transition-colors duration-150 ease-out hover:bg-m-ink/[0.039] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet/40 data-[state=open]:bg-m-ink/[0.039]"
                >
                  <span className="flex items-center">
                    {MARKED.map((t, i) => (
                      <Image
                        key={t.id}
                        src={t.mark ?? ''}
                        alt=""
                        width={18}
                        height={18}
                        className={cn('h-[18px] w-[18px] rounded-[4px] ring-2 ring-m-surface', i > 0 && '-ml-1.5')}
                      />
                    ))}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-m-ink/56 transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={8} data-surface="marketing" className="border-0 bg-m-ink font-sans text-[12px] text-m-surface">
              {OPEN_LABEL}
            </TooltipContent>
          </Tooltip>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            aria-label="Coding agents"
            data-surface="marketing"
            style={{ background: 'var(--m-surface)' }}
            className="min-w-[200px] rounded-panel border-m-border-muted p-1.5 text-m-ink shadow-card"
          >
            {TARGETS.map((t) => (
              <DropdownMenuItem
                key={t.id}
                onSelect={() => void open(t)}
                className="gap-2.5 rounded-card px-2 py-2 text-[14px] focus:bg-m-ink/[0.039] focus:text-m-ink"
              >
                {t.mark ? (
                  <Image src={t.mark} alt="" width={18} height={18} className="h-[18px] w-[18px] rounded-[4px]" />
                ) : (
                  <span className="h-[18px] w-[18px]" aria-hidden />
                )}
                <span className="flex-1">{t.label}</span>
                <ExternalLink className="h-3.5 w-3.5 text-m-ink/40" aria-hidden />
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator className="my-1.5 bg-m-border-muted" />
            <DropdownMenuItem asChild className="gap-2.5 rounded-card px-2 py-2 text-[14px] focus:bg-m-ink/[0.039] focus:text-m-ink">
              <a href={SKILL_MD_PATH}>
                <FileText className="h-[18px] w-[18px] text-m-ink/56" aria-hidden />
                <span className="flex-1">View SKILL.md</span>
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </TooltipProvider>
  );
}

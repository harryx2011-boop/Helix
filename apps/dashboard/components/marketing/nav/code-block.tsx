// A read-only code block that scrolls inside itself, with an optional status line on top.
import { cn } from '@/lib/utils';

export interface CodeBlockProps {
  label: string;
  text: string;
  status?: string;
  lead?: string;
  className?: string;
}

export function CodeBlock({ label, text, status, lead, className }: CodeBlockProps) {
  const hasLead = Boolean(lead) && text.startsWith(lead as string);
  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-card border border-m-border-faint bg-m-bg has-[pre:focus-visible]:ring-2 has-[pre:focus-visible]:ring-inset has-[pre:focus-visible]:ring-violet',
        className,
      )}
    >
      {status && (
        <div className="shrink-0 border-b border-m-border-faint px-3.5 py-1.5 font-mono text-xs tabular-nums text-m-ink">
          {status}
        </div>
      )}
      <pre
        tabIndex={0}
        role="region"
        aria-label={label}
        className="min-h-0 flex-1 overflow-auto py-3 pl-3.5 pr-6 font-mono text-xs leading-relaxed text-m-ink [mask-image:linear-gradient(to_right,black_calc(100%_-_1.5rem),transparent)] focus-visible:outline-none"
      >
        <code>
          {hasLead ? <span className="text-violet-deep">{lead}</span> : null}
          {hasLead ? text.slice((lead as string).length) : text}
        </code>
      </pre>
    </div>
  );
}

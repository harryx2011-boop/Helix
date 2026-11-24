import { AlertTriangle, Check, Copy } from '@/components/icons/lucide';
import type { CopyState } from '@/lib/use-copy';
import { cn } from '@/lib/utils';

const LAYER = 'absolute inset-0 h-full w-full transition-[opacity,transform,filter] duration-150 ease-out-strong';
const HIDDEN = 'scale-[0.6] opacity-0 blur-[2px]';

export function CopyGlyph({ state, className }: { state: CopyState; className?: string }) {
  return (
    <span aria-hidden className={cn('relative inline-block h-4 w-4 shrink-0', className)}>
      <Copy className={cn(LAYER, state !== 'idle' && HIDDEN)} />
      <Check className={cn(LAYER, 'text-success', state !== 'copied' && HIDDEN)} />
      <AlertTriangle className={cn(LAYER, 'text-destructive', state !== 'failed' && HIDDEN)} />
    </span>
  );
}

export const COPY_LABEL: Record<CopyState, string> = {
  idle: 'Copy code',
  copied: 'Copied',
  failed: 'Copy failed',
};

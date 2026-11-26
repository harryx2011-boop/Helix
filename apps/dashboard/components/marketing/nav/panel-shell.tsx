// The shared frame of every desktop menu panel: placement, open and close motion, the card.
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PanelProps {
  open: boolean;
  onNavigate: () => void;
}

export interface PanelGeometry {
  left: number;
  originX: number;
}

export interface PanelShellProps {
  id: string;
  labelledBy: string;
  open: boolean;
  instant: boolean;
  geometry: PanelGeometry;
  className?: string;
  children: React.ReactNode;
}

export function PanelShell({ id, labelledBy, open, instant, geometry, className, children }: PanelShellProps) {
  return (
    <div
      id={id}
      role="region"
      aria-labelledby={labelledBy}
      inert={!open}
      data-open={open}
      data-instant={instant}
      style={{ left: geometry.left, transformOrigin: `${geometry.originX}px 0` }}
      className={cn(
        'invisible absolute top-full z-50 max-w-[calc(100vw-2rem)] origin-top scale-[0.97] pt-1 opacity-0',
        'transition-[opacity,transform,visibility] duration-fast ease-out-strong',
        'data-[open=true]:visible data-[open=true]:scale-100 data-[open=true]:opacity-100',
        'data-[instant=true]:transition-none motion-reduce:scale-100',
        className,
      )}
    >
      <div className="overflow-hidden rounded-panel border border-m-border-muted bg-m-surface shadow-card">{children}</div>
    </div>
  );
}

// A plain list of links for the Docs and Tools menus.
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { NavRow } from './nav-rows';

export interface LinkListProps {
  rows: readonly NavRow[];
  onNavigate: () => void;
  className?: string;
}

export function LinkList({ rows, onNavigate, className }: LinkListProps) {
  return (
    <ul className={cn('grid gap-0.5 p-2', className)}>
      {rows.map((row) => (
        <li key={row.href}>
          <Link
            href={row.href}
            onClick={onNavigate}
            className="flex h-9 items-center rounded-card px-3 text-sm font-medium text-m-ink/72 transition-colors duration-fast ease-out-strong hover:bg-violet-8 hover:text-m-ink focus-visible:bg-violet-8 focus-visible:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet"
          >
            <span className="truncate">{row.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

import Link from 'next/link';
import { endpointById } from '@/lib/catalog';
import type { Endpoint } from '@/lib/endpoints';
import { cn } from '@/lib/utils';
import { IconTile } from './icon-tile';

export interface EndpointCardItem {
  id: Endpoint;
  blurb: string;
}

export interface EndpointCardsProps {
  /** The first item is the main one and is shown large; the rest follow as a plain list. */
  items: readonly EndpointCardItem[];
  className?: string;
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/40';

export function EndpointCards({ items, className }: EndpointCardsProps) {
  const rows = items.flatMap((item) => {
    const def = endpointById(item.id);
    return def ? [{ item, def }] : [];
  });
  const [main, ...rest] = rows;
  if (!main) return null;

  return (
    <div className={cn('grid grid-cols-1 gap-10 px-2 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center lg:gap-20', className)}>
      <Link href={main.def.route} className={cn('group flex min-w-0 flex-col items-start rounded-card', FOCUS)}>
        <IconTile icon={main.def.icon} size="lg" />
        <span className="mt-5 text-[28px] font-medium leading-tight tracking-tight text-m-ink">{main.def.name}</span>
        <span className="mt-3 max-w-[460px] text-[18px] leading-relaxed text-m-ink/72">{main.item.blurb}</span>
        <span className="mt-5 text-[14px] font-medium text-violet transition-colors duration-150 ease-out group-hover:text-violet-hover">
          Learn more
        </span>
      </Link>

      <ul className="flex min-w-0 flex-col gap-7">
        {rest.map(({ item, def }) => (
          <li key={def.id}>
            <Link href={def.route} className={cn('group block min-w-0 rounded-card', FOCUS)}>
              <span className="text-[16px] font-medium leading-tight tracking-tight text-m-ink transition-colors duration-150 ease-out group-hover:text-violet">
                {def.name}
              </span>
              <span className="mt-1.5 block max-w-[420px] text-[14px] leading-relaxed text-m-ink/64">{item.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

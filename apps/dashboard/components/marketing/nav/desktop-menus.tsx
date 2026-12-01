// The desktop menu bar: disclosure triggers, each opening its registered panel, then the Status link.
'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronDown } from '@/components/icons/lucide';
import { cn } from '@/lib/utils';
import { NAV_MENUS, type MenuId } from './menus';
import { STATUS_LINK } from './nav-rows';
import { placePanel } from './panel-geometry';
import { PanelShell, type PanelGeometry } from './panel-shell';

const ORIGIN: PanelGeometry = { left: 0, originX: 0 };

const linkClass =
  'flex items-center rounded-card px-3 py-2 text-sm text-m-ink/72 transition-colors duration-fast ease-out-strong hover:text-m-ink focus-visible:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet focus-visible:transition-none';

const triggerClass =
  'flex items-center gap-1 rounded-card px-3 py-2 text-sm text-m-ink/72 transition-colors duration-fast ease-out-strong hover:text-m-ink focus-visible:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet data-[open=true]:bg-m-ink/[0.039] data-[open=true]:text-m-ink data-[instant=true]:transition-none';

export function DesktopMenus() {
  const [open, setOpen] = React.useState<MenuId | null>(null);
  const [instant, setInstant] = React.useState(false);
  const [scrimTop, setScrimTop] = React.useState(0);
  const [geometry, setGeometry] = React.useState<Partial<Record<MenuId, PanelGeometry>>>({});
  const navRef = React.useRef<HTMLElement>(null);
  const triggers = React.useRef<Partial<Record<MenuId, HTMLButtonElement | null>>>({});
  const focusOnOpen = React.useRef<MenuId | null>(null);
  const pathname = usePathname();

  const close = React.useCallback(() => setOpen(null), []);

  const focusPanel = React.useCallback((id: MenuId) => {
    const scope = `#nav-${id}-panel`;
    navRef.current?.querySelector<HTMLElement>(`${scope} a[tabindex="0"], ${scope} a:not([tabindex])`)?.focus();
  }, []);

  const openMenu = (id: MenuId, byKeyboard: boolean) => {
    const menu = NAV_MENUS.find((m) => m.id === id);
    const trigger = triggers.current[id];
    if (menu && trigger) {
      const gutter = parseFloat(getComputedStyle(trigger.offsetParent ?? trigger).paddingLeft) || 0;
      setGeometry((g) => ({ ...g, [id]: placePanel(menu.anchor, trigger, gutter) }));
    }
    const here = document.activeElement;
    if (!byKeyboard && here instanceof HTMLElement && here !== trigger && navRef.current?.contains(here)) here.blur();
    setScrimTop(navRef.current?.closest('header')?.getBoundingClientRect().bottom ?? 0);
    setInstant(byKeyboard);
    setOpen(id);
  };

  React.useEffect(() => setOpen(null), [pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      triggers.current[open]?.focus();
      setOpen(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  React.useEffect(() => {
    if (!open || focusOnOpen.current !== open) return;
    focusOnOpen.current = null;
    focusPanel(open);
  }, [open, focusPanel]);

  const onTriggerKeyDown = (id: MenuId) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (open === id) focusPanel(id);
    else {
      focusOnOpen.current = id;
      openMenu(id, true);
    }
  };

  return (
    <nav
      ref={navRef}
      aria-label="Primary"
      onPointerLeave={(e) => e.pointerType === 'mouse' && close()}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next && !e.currentTarget.contains(next)) close();
      }}
      className="ml-6 hidden items-stretch gap-1 lg:flex"
    >
      {open && (
        <div
          aria-hidden
          data-nav-scrim
          style={{ top: scrimTop }}
          className={cn('pointer-events-none fixed inset-x-0 bottom-0', !instant && 'motion-safe:animate-fade-in')}
        >
          <div className="h-full bg-m-bg" />
        </div>
      )}
      {NAV_MENUS.map(({ id, label, Panel }) => (
        <div key={id} className="flex items-center" onPointerEnter={(e) => e.pointerType === 'mouse' && openMenu(id, false)}>
          <button
            ref={(el) => {
              triggers.current[id] = el;
            }}
            type="button"
            id={`nav-${id}-trigger`}
            aria-expanded={open === id}
            aria-controls={`nav-${id}-panel`}
            data-open={open === id}
            data-instant={instant}
            onClick={(e) => (open === id ? close() : openMenu(id, e.detail === 0))}
            onKeyDown={onTriggerKeyDown(id)}
            className={triggerClass}
          >
            {label}
            <ChevronDown
              className={cn('h-3.5 w-3.5', !instant && 'transition-transform duration-fast ease-out-strong', open === id && 'rotate-180')}
              aria-hidden
            />
          </button>
          <PanelShell
            id={`nav-${id}-panel`}
            labelledBy={`nav-${id}-trigger`}
            open={open === id}
            instant={instant}
            geometry={geometry[id] ?? ORIGIN}
          >
            <Panel open={open === id} onNavigate={close} />
          </PanelShell>
        </div>
      ))}
      <Link
        href={STATUS_LINK.href}
        onFocus={close}
        onPointerEnter={(e) => e.pointerType === 'mouse' && close()}
        className={cn(linkClass, 'self-center')}
      >
        {STATUS_LINK.label}
      </Link>
    </nav>
  );
}

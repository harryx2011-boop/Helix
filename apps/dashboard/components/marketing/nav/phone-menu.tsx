// The phone menu: its own full-height sheet with the endpoints and docs, the app button docked at the bottom.
'use client';
import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from '@/components/icons/lucide';
import { Logo } from '@/components/shell/logo';
import { PillButton } from '@/components/shared/pill-button';
import { GITHUB_URL } from '@/lib/github-stars';
import { GithubMark } from '../github-mark';
import { DOCS_ROWS, TOOL_ROWS, type AppCta } from './nav-rows';
import { PhoneRow } from './phone-row';
import { PREVIEW_GROUPS } from './wire-previews';

export interface PhoneMenuProps {
  stars: string | null;
  cta: AppCta;
}

const DESKTOP_QUERY = '(min-width: 1024px)';
const FOCUSABLE = 'a[href], button:not([disabled])';

const headingClass = 'px-2 pb-1 pt-5 text-sm font-semibold text-m-ink';

export function PhoneMenu({ stars, cta }: PhoneMenuProps) {
  const [open, setOpen] = React.useState(false);
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  const dismiss = React.useCallback(() => dialogRef.current?.close(), []);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  React.useEffect(dismiss, [pathname, dismiss]);

  React.useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    const query = window.matchMedia?.(DESKTOP_QUERY);
    const onChange = (e: MediaQueryListEvent) => e.matches && dismiss();
    query?.addEventListener('change', onChange);
    return () => {
      root.style.overflow = previous;
      query?.removeEventListener('change', onChange);
    };
  }, [open, dismiss]);

  const onClosed = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab') return;
    const items = e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = items[0];
    const last = items[items.length - 1];
    const here = document.activeElement;
    if (!first || !last) return;
    if (e.shiftKey && (here === first || here === e.currentTarget)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && here === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="nav-phone"
        onClick={() => setOpen(true)}
        className="ml-auto flex h-11 w-11 items-center justify-center rounded-card text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>
      <dialog
        ref={dialogRef}
        id="nav-phone"
        aria-label="Menu"
        onClose={onClosed}
        onKeyDown={onKeyDown}
        className="m-0 h-dvh max-h-none w-screen max-w-none flex-col border-0 bg-m-bg p-0 text-m-ink open:flex"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-m-border-faint pl-4 pr-2">
          <Link href="/" aria-label="Helix home" onClick={dismiss} className="flex items-center">
            <Logo className="h-12 w-auto text-m-ink" />
          </Link>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close menu"
            onClick={dismiss}
            className="flex h-11 w-11 items-center justify-center rounded-card text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
          <h2 className={headingClass}>APIs</h2>
          {PREVIEW_GROUPS.map((group) => (
            <ul key={group[0]?.id} className="mb-2">
              {group.map((p) => (
                <PhoneRow key={p.id} href={p.route} label={p.name} detail={p.sentence} onNavigate={dismiss} />
              ))}
            </ul>
          ))}
          <h2 className={headingClass}>Docs</h2>
          <ul>
            {DOCS_ROWS.map((row) => (
              <PhoneRow key={row.href} href={row.href} label={row.label} onNavigate={dismiss} />
            ))}
          </ul>
          <h2 className={headingClass}>Tools</h2>
          <ul>
            {TOOL_ROWS.filter((row) => row.href !== cta.href).map((row) => (
              <PhoneRow key={row.href} href={row.href} label={row.label} onNavigate={dismiss} />
            ))}
          </ul>
        </div>
        <div className="flex shrink-0 items-center gap-3 border-t border-m-border-faint bg-m-bg px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <Link
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={stars ? `Helix on GitHub, ${stars} stars` : 'Helix on GitHub'}
            className="flex min-h-11 items-center gap-2 rounded-card px-2 text-sm text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet"
          >
            <GithubMark className="h-4 w-4" />
            {stars ? <span className="font-mono text-xs tabular-nums">{stars}</span> : null}
          </Link>
          <PillButton href={cta.href} variant="primary" className="min-h-11 flex-1">
            {cta.label}
          </PillButton>
        </div>
      </dialog>
    </>
  );
}

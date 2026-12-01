// The marketing top bar: logo, the Wire Preview menus, GitHub with stars, the app button, and the phone menu.
import Link from 'next/link';
import { Logo } from '@/components/shell/logo';
import { PillButton } from '@/components/shared/pill-button';
import { GITHUB_URL } from '@/lib/github-stars';
import { GithubMark } from './github-mark';
import { DesktopMenus } from './nav/desktop-menus';
import { APP_CTA } from './nav/nav-rows';
import { PhoneMenu } from './nav/phone-menu';

export interface NavProps {
  stars?: string | null;
}

const countOrNull = (stars: string | null): string | null => (stars && stars !== '0' ? stars : null);

export function Nav({ stars: rawStars = null }: NavProps) {
  const stars = countOrNull(rawStars);
  return (
    <header className="sticky top-0 z-40 border-b border-m-border-faint bg-m-bg">
      <div className="relative mx-auto flex h-16 max-w-container items-center px-4">
        <Link
          href="/"
          aria-label="Helix home"
          className="flex items-center rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet"
        >
          <Logo className="h-12 w-auto text-m-ink" />
        </Link>
        <DesktopMenus />
        <div className="ml-auto hidden items-center gap-3 lg:flex">
          <Link
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={stars ? `Helix on GitHub, ${stars} stars` : 'Helix on GitHub'}
            className="flex items-center gap-2 rounded-card px-3 py-2 text-sm text-m-ink/72 transition-colors duration-fast ease-out-strong hover:text-m-ink focus-visible:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet"
          >
            <GithubMark className="h-4 w-4" />
            {stars ? <span className="font-mono text-xs tabular-nums">{stars}</span> : 'GitHub'}
          </Link>
          <PillButton href={APP_CTA.href} variant="primary">
            {APP_CTA.label}
          </PillButton>
        </div>
        <PhoneMenu stars={stars} cta={APP_CTA} />
      </div>
    </header>
  );
}

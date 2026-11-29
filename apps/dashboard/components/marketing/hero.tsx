import { HeroPanel } from './hero-panel';
import { GridCells } from '@/components/shared/ambient';
import { PillButton } from '@/components/shared/pill-button';
import { GithubMark } from './github-mark';
import { SetupPrompt } from './setup-prompt';
import { GITHUB_URL } from '@/lib/github-stars';

export function Hero() {
  return (
    <section className="relative overflow-hidden pb-32 pt-20 sm:pt-28">
      <GridCells
        labels={{ tl: '[ 200 OK ]', tr: '[ SCRAPE ]', bl: '[ .JSON ]', br: '[ .MD ]' }}
        clusters={[
          { col: 1, row: 2, size: 4 },
          { col: 0, row: 4, size: 3, assemble: true },
          { col: 9, row: 1, size: 3, accent: true },
          { col: 10, row: 4, size: 4, assemble: true },
        ]}
        crosshairs
        fade="bottom"
      />

      <div className="mx-auto flex min-w-0 max-w-container flex-col items-center px-4 text-center">
        <h1
          data-reveal
          className="max-w-[760px] text-[44px] font-normal leading-[1.03] tracking-tightest sm:text-[64px]"
        >
          A frontier
          <br />
          <span className="text-violet">utility hub</span>
        </h1>

        <div className="relative flex flex-col items-center">
          <p data-reveal className="mt-5 max-w-[560px] text-[18px] leading-relaxed text-m-ink/72">
            Scrape, parse, search and crawl — on your own keys.{' '}
            <span className="rounded-card bg-m-ink/[0.039] px-1.5 py-0.5">Completely open source, run it locally.</span>
          </p>

          <div data-reveal className="mt-8 flex flex-col gap-3 sm:flex-row">
            <PillButton href="/download" variant="primary">
              Get the app
            </PillButton>
            <PillButton href={GITHUB_URL} variant="secondary">
              <GithubMark className="h-4 w-4" />
              View on GitHub
            </PillButton>
          </div>

          <div data-reveal className="mt-4">
            <SetupPrompt />
          </div>
        </div>

        <div data-reveal className="relative mt-16 w-full min-w-0 max-w-full">
          <HeroPanel id="ladder" />
        </div>
      </div>
    </section>
  );
}

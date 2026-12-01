import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Nav } from './nav';
import { NAV_MENUS } from './nav/menus';
import { DOCS_ROWS, STATUS_LINK } from './nav/nav-rows';
import { PREVIEW_IDS, WIRE_PREVIEWS, previewById, requestText } from './nav/wire-previews';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.style.overflow = '';
});

const trigger = (name: string) => screen.getByRole('button', { name });
const panel = (id: string) => document.getElementById(`nav-${id}-panel`) as HTMLElement;
const row = (id: string) => document.querySelector<HTMLAnchorElement>(`[data-preview="${id}"]`) as HTMLAnchorElement;
const heading = (id: string) => panel(id).querySelector('h3')?.textContent;
const keyboardClick = (el: HTMLElement) => fireEvent.click(el, { detail: 0 });
const mouse = { pointerType: 'mouse' } as const;

describe('Nav, desktop menus', () => {
  it('S1: the menus are a registry of two disclosure buttons, not role=menu', () => {
    render(<Nav stars="1.2k" />);
    expect(NAV_MENUS.map((m) => m.id)).toEqual(['apis', 'docs']);
    for (const { id, label } of NAV_MENUS) {
      const button = trigger(label);
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(button.getAttribute('aria-controls')).toBe(`nav-${id}-panel`);
      expect(button.getAttribute('aria-haspopup')).toBeNull();
    }
    expect(document.querySelector('[role="menu"], [role="menuitem"]')).toBeNull();
  });

  it('S2: Enter or Space (a keyboard click) opens APIs on the default endpoint', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    expect(trigger('APIs').getAttribute('aria-expanded')).toBe('true');
    expect(panel('apis').getAttribute('data-open')).toBe('true');
    expect(panel('apis').getAttribute('data-instant')).toBe('true');
    expect(heading('apis')).toBe('Scrape');
  });

  it('S3: Down on the trigger enters the list at the shown endpoint, and Down, Up, Home and End move the preview', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    fireEvent.keyDown(trigger('APIs'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(row('scrape'));

    fireEvent.keyDown(row('scrape'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(row('document'));
    expect(heading('apis')).toBe('Document');
    expect(panel('apis').textContent).toContain(requestText(previewById('document')).split('\n')[0]);

    fireEvent.keyDown(row('document'), { key: 'ArrowUp' });
    fireEvent.keyDown(row('scrape'), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(row('map'));

    fireEvent.keyDown(row('map'), { key: 'End' });
    expect(document.activeElement).toBe(row(PREVIEW_IDS[PREVIEW_IDS.length - 1]!));
    expect(heading('apis')).toBe('Agent');
    fireEvent.keyDown(row('agent'), { key: 'Home' });
    expect(document.activeElement).toBe(row(PREVIEW_IDS[0]!));
    expect(heading('apis')).toBe('Search');
  });

  it('S4: only the shown row is a tab stop, so Tab leaves the list in order', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    const stops = [...panel('apis').querySelectorAll<HTMLAnchorElement>('ul a')].filter((a) => a.tabIndex === 0);
    expect(stops.map((a) => a.dataset.preview)).toEqual(['scrape']);
    const tabbable = [...panel('apis').querySelectorAll<HTMLElement>('a, pre')].filter((el) => el.tabIndex === 0);
    expect(tabbable.map((el) => el.tagName)).toEqual(['A', 'PRE', 'PRE', 'A']);
  });

  it('S5: Escape closes the panel and returns focus to its trigger', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    fireEvent.keyDown(trigger('APIs'), { key: 'ArrowDown' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger('APIs').getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger('APIs'));
  });

  it('S6: a press outside closes the panel, a press inside does not', () => {
    render(<Nav />);
    keyboardClick(trigger('Docs'));
    fireEvent.pointerDown(panel('docs'));
    expect(trigger('Docs').getAttribute('aria-expanded')).toBe('true');
    fireEvent.pointerDown(document.body);
    expect(trigger('Docs').getAttribute('aria-expanded')).toBe('false');
  });

  it('S7: hovering a row switches the preview only after the pointer rests on it', () => {
    render(<Nav />);
    fireEvent.pointerEnter(trigger('APIs'), mouse);
    expect(trigger('APIs').getAttribute('aria-expanded')).toBe('true');
    expect(panel('apis').getAttribute('data-instant')).toBe('false');

    fireEvent.pointerMove(row('crawl'), mouse);
    act(() => void vi.advanceTimersByTime(40));
    fireEvent.pointerMove(row('interact'), mouse);
    act(() => void vi.advanceTimersByTime(60));
    expect(heading('apis')).toBe('Scrape');
    act(() => void vi.advanceTimersByTime(60));
    expect(heading('apis')).toBe('Interact');
  });

  it('S8: leaving the list for the preview keeps what was shown', () => {
    render(<Nav />);
    fireEvent.pointerEnter(trigger('APIs'), mouse);
    fireEvent.pointerMove(row('map'), mouse);
    act(() => void vi.advanceTimersByTime(120));
    const intoPreview = panel('apis').querySelector('h3');
    fireEvent.pointerLeave(row('map').closest('ul') as HTMLElement, { ...mouse, relatedTarget: intoPreview });
    expect(heading('apis')).toBe('Map');
  });

  it('S9: reopening starts again from the default endpoint', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    fireEvent.keyDown(trigger('APIs'), { key: 'ArrowDown' });
    fireEvent.keyDown(row('scrape'), { key: 'End' });
    fireEvent.keyDown(document, { key: 'Escape' });
    keyboardClick(trigger('APIs'));
    expect(heading('apis')).toBe('Scrape');
  });

  it('S10: every endpoint row links to its product page and the preview links to its docs', () => {
    render(<Nav />);
    keyboardClick(trigger('APIs'));
    for (const p of WIRE_PREVIEWS) expect(row(p.id).getAttribute('href')).toBe(p.route);
    const docs = screen.getByRole('link', { name: 'Scrape docs' });
    expect(docs.getAttribute('href')).toBe('/docs/scrape');
  });

  it('S11: Docs opens in the same shell and lists its links', () => {
    render(<Nav />);
    keyboardClick(trigger('Docs'));
    expect(panel('docs').getAttribute('data-open')).toBe('true');
    expect(panel('docs').querySelectorAll('a')).toHaveLength(DOCS_ROWS.length);
  });

  it('S29: Tools is gone: no menu, no source row, and Status is a plain link in the header', () => {
    render(<Nav />);
    expect(screen.queryByRole('button', { name: 'Tools' })).toBeNull();
    expect(document.getElementById('nav-tools-panel')).toBeNull();
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(primary.querySelector('a[href="/download"]')).toBeNull();
    const status = screen.getByRole('link', { name: STATUS_LINK.label });
    expect(status.getAttribute('href')).toBe('/status');
    expect(primary.contains(status)).toBe(true);
    expect(status.getAttribute('aria-expanded')).toBeNull();
    keyboardClick(trigger('Docs'));
    fireEvent.focus(status);
    expect(panel('docs').getAttribute('data-open')).toBe('false');
  });

  it('S12: GitHub keeps its star count and the app button stays', () => {
    render(<Nav stars="1.2k" />);
    const github = screen.getAllByRole('link', { name: 'Helix on GitHub, 1.2k stars' });
    expect(github.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Open app|Get the source/ }).length).toBeGreaterThan(0);
  });

  it('S28: a star count of 0 is not drawn, in the header or the phone sheet, and a count of 1 is', () => {
    const githubLinks = () => [...document.querySelectorAll<HTMLAnchorElement>('a[href*="github.com"]')];
    const { unmount } = render(<Nav stars="0" />);
    expect(githubLinks()).toHaveLength(2);
    for (const link of githubLinks()) {
      expect(link.textContent).not.toContain('0');
      expect(link.getAttribute('aria-label')).toBe('Helix on GitHub');
    }
    unmount();

    render(<Nav stars="1" />);
    for (const link of githubLinks()) {
      expect(link.textContent).toContain('1');
      expect(link.getAttribute('aria-label')).toContain('1 stars');
    }
  });
});

describe('Nav, one trigger looks active at a time', () => {
  it('S22: hovering a trigger drops the keyboard focus ring left on another trigger', () => {
    render(<Nav />);
    trigger('Docs').focus();
    fireEvent.pointerEnter(trigger('APIs'), mouse);
    expect(document.activeElement).not.toBe(trigger('Docs'));
    expect(trigger('APIs').getAttribute('aria-expanded')).toBe('true');
  });

  it('S23: hovering the trigger that already has focus keeps focus', () => {
    render(<Nav />);
    trigger('Docs').focus();
    fireEvent.pointerEnter(trigger('Docs'), mouse);
    expect(document.activeElement).toBe(trigger('Docs'));
  });

  it('S24: an open menu dims the page behind it so no half-covered text shows past the panel', () => {
    render(<Nav />);
    expect(document.querySelector('[data-nav-scrim]')).toBeNull();
    fireEvent.pointerEnter(trigger('Docs'), mouse);
    const scrim = document.querySelector('[data-nav-scrim]') as HTMLElement;
    expect(scrim.getAttribute('aria-hidden')).toBe('true');
    expect(scrim.className).toContain('pointer-events-none');
    fireEvent.pointerDown(document.body);
    expect(document.querySelector('[data-nav-scrim]')).toBeNull();
  });

  it('S25: the scrim is fully opaque page colour, so no trace of the page shows past the panel', () => {
    render(<Nav />);
    fireEvent.pointerEnter(trigger('Docs'), mouse);
    const fill = (document.querySelector('[data-nav-scrim]') as HTMLElement).firstElementChild as HTMLElement;
    expect(fill.className).toContain('bg-m-bg');
    expect(fill.className).not.toMatch(/opacity-/);
  });

  it('S27: nothing animates on a keyboard action: no chevron turn, no tint fade, no colour fade on list rows', () => {
    render(<Nav />);
    const chevron = () => trigger('Docs').querySelector('svg') as unknown as SVGElement;
    fireEvent.pointerEnter(trigger('Docs'), mouse);
    expect(chevron().getAttribute('class')).toContain('transition-transform');
    fireEvent.pointerDown(document.body);
    keyboardClick(trigger('Docs'));
    expect(trigger('Docs').getAttribute('data-instant')).toBe('true');
    expect(trigger('Docs').className).toContain('data-[instant=true]:transition-none');
    expect(chevron().getAttribute('class')).not.toContain('transition');
    for (const link of document.querySelectorAll<HTMLElement>('#nav-docs-panel a, #nav-apis-panel a[data-preview]')) {
      expect(link.className, link.textContent ?? '').not.toMatch(/transition/);
    }
  });
});

describe('Nav, code blocks in the APIs panel', () => {
  it('S21: code scrolls sideways with a fade at the clipped edge, and the request block is not height-capped', () => {
    render(<Nav />);
    for (const kind of ['request', 'response']) {
      const pre = document.querySelector<HTMLElement>(`#nav-apis-panel pre[aria-label$="${kind}"]`) as HTMLElement;
      expect(pre.className).toMatch(/overflow-auto/);
      expect(pre.className).toMatch(/mask-image:linear-gradient\(to_right/);
    }
    const requestBlock = document.querySelector('#nav-apis-panel pre[aria-label$="request"]')?.parentElement as HTMLElement;
    expect(requestBlock.className).not.toMatch(/max-h-/);
  });

  it('S26: the preview fills the panel and the response block scrolls inside itself, so the docs link stays in view', () => {
    render(<Nav />);
    const pane = document.querySelector('#nav-apis-panel h3')?.parentElement?.parentElement as HTMLElement;
    expect(pane.className).toContain('h-full');
    const responseBlock = document.querySelector('#nav-apis-panel pre[aria-label$="response"]')?.parentElement as HTMLElement;
    expect(responseBlock.className).toContain('flex-1');
    expect(responseBlock.className).toMatch(/min-h-/);
    const docsLink = screen.getByRole('link', { name: 'Scrape docs' });
    expect(docsLink.className).toContain('shrink-0');
  });
});

describe('Nav, code block padding', () => {
  it('S31: code and its status line pad 16 px from the edge, the pane pad step, not 14 px', () => {
    render(<Nav />);
    const pre = document.querySelector<HTMLElement>('#nav-apis-panel pre[aria-label$="request"]') as HTMLElement;
    const status = document.querySelector<HTMLElement>('#nav-apis-panel pre[aria-label$="response"]')?.previousElementSibling as HTMLElement;
    expect(pre.classList.contains('pl-4')).toBe(true);
    expect(status.classList.contains('px-4')).toBe(true);
    for (const el of [pre, status]) expect(el.className).not.toContain('3.5');
  });
});

describe('Nav, phone menu', () => {
  const dialog = () => document.getElementById('nav-phone') as HTMLDialogElement;

  it('S13: the menu button opens a modal sheet, locks page scroll and names it a dialog', () => {
    render(<Nav />);
    const open = trigger('Open menu');
    expect(open.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(open);
    expect(dialog().hasAttribute('open')).toBe(true);
    expect(open.getAttribute('aria-expanded')).toBe('true');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close menu', hidden: true }));
  });

  it('S14: it lists every endpoint by name, the docs and Status, and docks the app button', () => {
    render(<Nav stars="1.2k" />);
    fireEvent.click(trigger('Open menu'));
    const sheet = dialog();
    for (const p of WIRE_PREVIEWS) {
      expect(sheet.querySelector(`a[href="${p.route}"]`)?.textContent).toBe(p.name);
    }
    for (const row of DOCS_ROWS) expect(sheet.querySelector(`a[href="${row.href}"]`)).not.toBeNull();
    expect(sheet.querySelector(`a[href="${STATUS_LINK.href}"]`)).not.toBeNull();
    expect([...sheet.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['APIs', 'Docs']);
    expect(sheet.querySelector('a[href="/download"]')).toBeNull();
    const dock = sheet.lastElementChild as HTMLElement;
    expect(dock.querySelector('a[href^="/app"], a[href="/download"]')).not.toBeNull();
    expect(dock.className).toContain('env(safe-area-inset-bottom');
    expect(sheet.querySelector('[role="tab"], [role="tablist"]')).toBeNull();
  });

  it('S30: group headings are 16 px semibold ink and rows are lighter, so the two levels differ by weight and colour, and no row carries a sentence', () => {
    render(<Nav />);
    fireEvent.click(trigger('Open menu'));
    const heading = dialog().querySelector('h2') as HTMLElement;
    const rowLabel = dialog().querySelector('ul a span') as HTMLElement;
    const classes = (el: HTMLElement) => el.className.split(/\s+/);
    expect(classes(heading)).toEqual(expect.arrayContaining(['text-base', 'font-semibold', 'text-m-ink']));
    expect(classes(heading)).not.toContain('text-sm');
    expect(classes(rowLabel)).toContain('text-base');
    expect(classes(rowLabel)).toContain('text-m-ink/72');
    expect(classes(rowLabel)).not.toContain('font-semibold');
    expect(classes(rowLabel)).not.toContain('font-medium');
    expect(classes(rowLabel)).not.toContain('font-bold');
    for (const link of dialog().querySelectorAll<HTMLElement>('ul a')) {
      expect(link.querySelectorAll('span'), link.textContent ?? '').toHaveLength(1);
    }
  });

  it('S15: the close button closes the sheet, returns focus to the menu button and unlocks scroll', async () => {
    render(<Nav />);
    fireEvent.click(trigger('Open menu'));
    fireEvent.click(screen.getByRole('button', { name: 'Close menu', hidden: true }));
    await act(async () => void vi.advanceTimersByTime(0));
    expect(dialog().hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(trigger('Open menu'));
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('S16: a close from the browser (Escape fires close) does the same', async () => {
    render(<Nav />);
    fireEvent.click(trigger('Open menu'));
    await act(async () => dialog().close());
    expect(trigger('Open menu').getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger('Open menu'));
  });

  it('S17: tap targets are at least 44 px', () => {
    render(<Nav />);
    fireEvent.click(trigger('Open menu'));
    const targets = [
      trigger('Open menu'),
      screen.getByRole('button', { name: 'Close menu', hidden: true }),
      ...dialog().querySelectorAll<HTMLElement>('ul a'),
    ];
    for (const el of targets) expect(el.className, el.textContent ?? el.ariaLabel ?? '').toMatch(/min-h-11|h-11/);
  });

  it('S18: Tab on the last control wraps to the first and Shift+Tab on the first wraps to the last, so focus never leaves the sheet', () => {
    render(<Nav />);
    fireEvent.click(trigger('Open menu'));
    const items = [...dialog().querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const middle = items[1] as HTMLElement;

    last.focus();
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(first);

    expect(fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);

    middle.focus();
    expect(fireEvent.keyDown(middle, { key: 'Tab' })).toBe(true);
    expect(document.activeElement).toBe(middle);
  });
});

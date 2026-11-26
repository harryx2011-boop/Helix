// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  initialPreviewState,
  isListKey,
  previewReducer,
  shownId,
  stepId,
  type PreviewState,
} from './preview-rules';
import { DEFAULT_PREVIEW_ID, PREVIEW_IDS } from './wire-previews';

describe('which preview shows', () => {
  it('shows the default until something is focused or hovered', () => {
    expect(shownId(initialPreviewState, DEFAULT_PREVIEW_ID)).toBe(DEFAULT_PREVIEW_ID);
  });

  it('shows the focused endpoint', () => {
    const state = previewReducer(initialPreviewState, { type: 'focus', id: 'crawl' });
    expect(shownId(state, DEFAULT_PREVIEW_ID)).toBe('crawl');
  });

  it('shows the hovered endpoint', () => {
    const state = previewReducer(initialPreviewState, { type: 'hover', id: 'map' });
    expect(shownId(state, DEFAULT_PREVIEW_ID)).toBe('map');
  });

  it('lets the latest of focus and hover win, either way round', () => {
    const focusThenHover = [
      { type: 'focus', id: 'map' },
      { type: 'hover', id: 'monitor' },
    ] as const;
    const hoverThenFocus = [
      { type: 'hover', id: 'monitor' },
      { type: 'focus', id: 'map' },
    ] as const;
    expect(shownId(focusThenHover.reduce(previewReducer, initialPreviewState), 'scrape')).toBe('monitor');
    expect(shownId(hoverThenFocus.reduce(previewReducer, initialPreviewState), 'scrape')).toBe('map');
  });

  it('goes back to the default on reset', () => {
    const picked = previewReducer(initialPreviewState, { type: 'focus', id: 'agent' });
    expect(shownId(previewReducer(picked, { type: 'reset' }), DEFAULT_PREVIEW_ID)).toBe(DEFAULT_PREVIEW_ID);
  });

  it('returns the same state object when nothing changes, so React skips the render', () => {
    const picked: PreviewState = previewReducer(initialPreviewState, { type: 'hover', id: 'map' });
    expect(previewReducer(picked, { type: 'hover', id: 'map' })).toBe(picked);
    expect(previewReducer(picked, { type: 'focus', id: 'map' })).toBe(picked);
    expect(previewReducer(initialPreviewState, { type: 'reset' })).toBe(initialPreviewState);
  });
});

describe('moving through the list', () => {
  const first = PREVIEW_IDS[0]!;
  const last = PREVIEW_IDS[PREVIEW_IDS.length - 1]!;

  it('steps down and up one row', () => {
    expect(stepId(PREVIEW_IDS, PREVIEW_IDS[2]!, 'ArrowDown')).toBe(PREVIEW_IDS[3]);
    expect(stepId(PREVIEW_IDS, PREVIEW_IDS[2]!, 'ArrowUp')).toBe(PREVIEW_IDS[1]);
  });

  it('stops at the ends instead of wrapping', () => {
    expect(stepId(PREVIEW_IDS, last, 'ArrowDown')).toBe(last);
    expect(stepId(PREVIEW_IDS, first, 'ArrowUp')).toBe(first);
  });

  it('jumps to the ends with Home and End', () => {
    expect(stepId(PREVIEW_IDS, PREVIEW_IDS[4]!, 'Home')).toBe(first);
    expect(stepId(PREVIEW_IDS, PREVIEW_IDS[4]!, 'End')).toBe(last);
  });

  it('knows which keys it owns', () => {
    expect(['ArrowDown', 'ArrowUp', 'Home', 'End'].every(isListKey)).toBe(true);
    expect(['Tab', 'Enter', 'Escape', 'ArrowLeft', ' '].some(isListKey)).toBe(false);
  });
});

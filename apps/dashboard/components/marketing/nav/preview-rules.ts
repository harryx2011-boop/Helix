// Pure rules for which endpoint the preview pane shows, and how arrow keys move through the list.
import type { PreviewId } from './wire-previews';

export const HOVER_INTENT_MS = 90;

export interface PreviewState {
  pinned: PreviewId | null;
}

export type PreviewEvent =
  | { type: 'focus'; id: PreviewId }
  | { type: 'hover'; id: PreviewId }
  | { type: 'reset' };

export const initialPreviewState: PreviewState = { pinned: null };

export function previewReducer(state: PreviewState, event: PreviewEvent): PreviewState {
  if (event.type === 'reset') return state.pinned === null ? state : initialPreviewState;
  return state.pinned === event.id ? state : { pinned: event.id };
}

export function shownId(state: PreviewState, fallback: PreviewId): PreviewId {
  return state.pinned ?? fallback;
}

export type ListKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End';

export const isListKey = (key: string): key is ListKey =>
  key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End';

export function stepId(ids: readonly PreviewId[], from: PreviewId, key: ListKey): PreviewId {
  const last = ids.length - 1;
  const at = Math.max(0, ids.indexOf(from));
  if (key === 'Home') return ids[0] as PreviewId;
  if (key === 'End') return ids[last] as PreviewId;
  const next = key === 'ArrowDown' ? Math.min(at + 1, last) : Math.max(at - 1, 0);
  return ids[next] as PreviewId;
}

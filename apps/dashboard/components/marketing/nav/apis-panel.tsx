// The APIs menu body: endpoints on the left, the focused or hovered endpoint's true request and response on the right.
'use client';
import * as React from 'react';
import { ApiRow } from './api-row';
import type { PanelProps } from './panel-shell';
import { PreviewPane } from './preview-pane';
import {
  HOVER_INTENT_MS,
  initialPreviewState,
  isListKey,
  previewReducer,
  shownId,
  stepId,
} from './preview-rules';
import { DEFAULT_PREVIEW_ID, PREVIEW_GROUPS, PREVIEW_IDS, previewById, type PreviewId } from './wire-previews';

export function ApisPanel({ open, onNavigate }: PanelProps) {
  const [state, dispatch] = React.useReducer(previewReducer, initialPreviewState);
  const rows = React.useRef<Partial<Record<PreviewId, HTMLAnchorElement | null>>>({});
  const timer = React.useRef<number | undefined>(undefined);
  const shown = shownId(state, DEFAULT_PREVIEW_ID);

  const cancelAim = React.useCallback(() => window.clearTimeout(timer.current), []);

  const aimAt = (id: PreviewId) => {
    cancelAim();
    if (id === shown) return;
    timer.current = window.setTimeout(() => dispatch({ type: 'hover', id }), HOVER_INTENT_MS);
  };

  React.useEffect(() => {
    if (open) return;
    cancelAim();
    dispatch({ type: 'reset' });
  }, [open, cancelAim]);

  React.useEffect(() => cancelAim, [cancelAim]);

  const onRowKeyDown = (id: PreviewId) => (e: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (!isListKey(e.key)) return;
    e.preventDefault();
    rows.current[stepId(PREVIEW_IDS, id, e.key)]?.focus();
  };

  return (
    <div className="grid h-[36rem] max-h-[calc(100dvh-6rem)] w-[56rem] max-w-full grid-cols-[16rem_minmax(0,1fr)]">
      <ul onPointerLeave={cancelAim} className="min-h-0 overflow-y-auto border-r border-m-border-faint p-2">
        {PREVIEW_GROUPS.map((group, g) =>
          group.map((preview, i) => (
            <ApiRow
              key={preview.id}
              preview={preview}
              shown={preview.id === shown}
              spaced={g > 0 && i === 0}
              rowRef={(el) => {
                rows.current[preview.id] = el;
              }}
              onFocusRow={() => dispatch({ type: 'focus', id: preview.id })}
              onAim={() => aimAt(preview.id)}
              onKeyDown={onRowKeyDown(preview.id)}
              onNavigate={onNavigate}
            />
          )),
        )}
      </ul>
      <div className="min-h-0 overflow-y-auto [mask-image:linear-gradient(to_bottom,black_calc(100%_-_1.5rem),transparent)]">
        <PreviewPane preview={previewById(shown)} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

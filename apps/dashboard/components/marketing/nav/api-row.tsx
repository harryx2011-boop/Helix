// One endpoint in the APIs list: a link to its product page that drives the preview.
import * as React from 'react';
import Link from 'next/link';
import type { WirePreview } from './wire-previews';

export interface ApiRowProps {
  preview: WirePreview;
  shown: boolean;
  spaced: boolean;
  rowRef: (el: HTMLAnchorElement | null) => void;
  onFocusRow: () => void;
  onAim: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLAnchorElement>) => void;
  onNavigate: () => void;
}

export function ApiRow({ preview, shown, spaced, rowRef, onFocusRow, onAim, onKeyDown, onNavigate }: ApiRowProps) {
  return (
    <li className={spaced ? 'mt-3' : undefined}>
      <Link
        ref={rowRef}
        href={preview.route}
        data-preview={preview.id}
        data-shown={shown}
        tabIndex={shown ? 0 : -1}
        onFocus={onFocusRow}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onAim()}
        onPointerMove={(e) => e.pointerType === 'mouse' && onAim()}
        onKeyDown={onKeyDown}
        onClick={onNavigate}
        className="flex h-9 items-center rounded-card px-3 text-sm font-medium text-m-ink/72 transition-colors duration-fast ease-out-strong data-[shown=true]:bg-violet-8 data-[shown=true]:text-m-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet"
      >
        <span className="truncate">{preview.name}</span>
      </Link>
    </li>
  );
}

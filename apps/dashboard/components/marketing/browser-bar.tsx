import * as React from 'react';

/** The address bar drawn at the top of the three Hard parts demo windows. */
export function BrowserBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center border-b border-m-border-faint px-3 py-2">
      <span className="flex-1 truncate rounded-card bg-m-surface px-2 py-0.5 text-center font-mono text-[11px] text-m-ink/48">
        {children}
      </span>
    </div>
  );
}

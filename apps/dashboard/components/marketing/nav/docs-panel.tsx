// The Docs menu body.
import { LinkList } from './link-list';
import { DOCS_ROWS } from './nav-rows';
import type { PanelProps } from './panel-shell';

export function DocsPanel({ onNavigate }: PanelProps) {
  return <LinkList rows={DOCS_ROWS} onNavigate={onNavigate} className="w-[28rem] max-w-full grid-cols-2" />;
}

// The Tools menu body.
import { LinkList } from './link-list';
import { TOOL_ROWS } from './nav-rows';
import type { PanelProps } from './panel-shell';

export function ToolsPanel({ onNavigate }: PanelProps) {
  return <LinkList rows={TOOL_ROWS} onNavigate={onNavigate} className="w-[14rem] max-w-full" />;
}

// The registry of desktop menus: a new menu is one row here and one panel component.
import type * as React from 'react';
import { ApisPanel } from './apis-panel';
import { DocsPanel } from './docs-panel';
import type { PanelProps } from './panel-shell';
import { ToolsPanel } from './tools-panel';

export type MenuId = 'apis' | 'docs' | 'tools';

export interface NavMenu {
  id: MenuId;
  label: string;
  anchor: 'edge' | 'trigger';
  Panel: React.ComponentType<PanelProps>;
}

export const NAV_MENUS: readonly NavMenu[] = [
  { id: 'apis', label: 'APIs', anchor: 'edge', Panel: ApisPanel },
  { id: 'docs', label: 'Docs', anchor: 'trigger', Panel: DocsPanel },
  { id: 'tools', label: 'Tools', anchor: 'trigger', Panel: ToolsPanel },
];

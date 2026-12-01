// The registry of desktop menus: a new menu is one row here and one panel component.
import type * as React from 'react';
import { ApisPanel } from './apis-panel';
import { DocsPanel } from './docs-panel';
import type { PanelProps } from './panel-shell';

export type MenuId = 'apis' | 'docs';

export interface NavMenu {
  id: MenuId;
  label: string;
  anchor: 'edge' | 'trigger';
  Panel: React.ComponentType<PanelProps>;
}

export const NAV_MENUS: readonly NavMenu[] = [
  { id: 'apis', label: 'APIs', anchor: 'edge', Panel: ApisPanel },
  { id: 'docs', label: 'Docs', anchor: 'trigger', Panel: DocsPanel },
];

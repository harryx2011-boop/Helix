// Where a desktop panel sits: under its trigger, or flush with the header's content gutter, plus the point it grows from.
import type { PanelGeometry } from './panel-shell';

export interface TriggerBox {
  offsetLeft: number;
  offsetWidth: number;
}

export function placePanel(anchor: 'edge' | 'trigger', trigger: TriggerBox, gutter: number): PanelGeometry {
  const left = anchor === 'edge' ? gutter : trigger.offsetLeft;
  return { left, originX: trigger.offsetLeft + trigger.offsetWidth / 2 - left };
}

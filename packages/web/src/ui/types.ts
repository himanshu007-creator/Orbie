import type { Device, Power, ToolClient } from '@receipts/core';

/** Props shared by the panels used both in SimShow and in the MCP App views. */
export interface PanelProps<T> {
  data: T;
  call: ToolClient['call'];
  /** Replace what the panel shows with a newer tool result. */
  set(next: unknown): void;
}

export type LiveDevice = Device & { state: Power };

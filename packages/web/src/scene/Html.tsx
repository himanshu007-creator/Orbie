import { Html as DreiHtml } from '@react-three/drei';
import type { ComponentProps } from 'react';

/** The element every label is attached to. Set once when the canvas is created and never changed afterwards. */
export const overlay: { current: HTMLElement | null } = { current: null };

// drei's Html re-attaches its DOM node when its target element changes after mount (the canvas wrapper becomes
// `events.connected` a moment later) but never re-renders into the new root, so the first label comes out empty.
// Giving it a fixed portal keeps the target constant from the first render.
export function Html(props: ComponentProps<typeof DreiHtml>) {
  return <DreiHtml portal={overlay as never} {...props} />;
}

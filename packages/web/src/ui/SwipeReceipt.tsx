import { useDrag } from '@use-gesture/react';
import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect } from 'react';
import type { Receipt } from '@receipts/core';
import { ReceiptCard } from './Receipt.tsx';

const COMMIT_PX = 96;
let nudged = false;

// Tap to share, swipe left to undo, swipe right to clear it away. Each also exists as a button or a key, so the
// gestures are shortcuts and never the only way.
export default function SwipeReceipt({
  r,
  fresh,
  chainOk,
  onUndo,
  onShare,
  onClear,
}: {
  r: Receipt;
  fresh: boolean;
  chainOk?: boolean;
  onUndo(): void;
  onShare(): void;
  onClear(): void;
}) {
  const x = useMotionValue(0);
  const settle = () => animate(x, 0, { type: 'spring', stiffness: 300, damping: 30 });

  // The first receipt nudges left, right, then settles, so the gesture is discoverable without any text.
  useEffect(() => {
    if (!fresh || nudged) return;
    nudged = true;
    void animate(x, [0, -24, 24, 0], { duration: 0.9, delay: 0.7 });
  }, [fresh, x]);

  const bind = useDrag(
    ({ movement: [mx], velocity: [vx], last, tap }) => {
      if (tap) return onShare();
      if (!last) return x.set(mx);
      if (Math.abs(mx) < COMMIT_PX && vx <= 0.5) return void settle();
      if (mx < 0) return void (onUndo(), settle());
      // Flick it off to the right, then let it go.
      void animate(x, 480, { duration: 0.22 }).then(onClear);
    },
    { axis: 'x', filterTaps: true, rubberband: true },
  );

  return (
    <div className="swipe-lane">
      <motion.div
        {...(bind() as object)}
        style={{ x, touchAction: 'pan-y' }}
        className="swipe"
        role="button"
        tabIndex={0}
        aria-label="Receipt. Press Enter to share it."
        onKeyDown={(e) => e.key === 'Enter' && onShare()}
      >
        <ReceiptCard r={r} fresh={fresh} chainOk={chainOk} />
      </motion.div>
      <p className="swipe-hint" aria-hidden>
        Tap to share · swipe left to undo · swipe right to clear
      </p>
    </div>
  );
}

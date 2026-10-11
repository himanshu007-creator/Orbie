import { useDrag } from '@use-gesture/react';
import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect } from 'react';
import type { Receipt } from '@receipts/core';
import { ReceiptCard } from './Receipt.tsx';

const COMMIT_PX = 96;
let nudged = false;

// Swipe left to undo, right to share. Both also exist as buttons and keys, so this is a shortcut, never the only way.
export default function SwipeReceipt({
  r,
  fresh,
  chainOk,
  onUndo,
  onShare,
}: {
  r: Receipt;
  fresh: boolean;
  chainOk?: boolean;
  onUndo(): void;
  onShare(): void;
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
    ({ movement: [mx], velocity: [vx], last }) => {
      if (!last) return x.set(mx);
      if (Math.abs(mx) >= COMMIT_PX || vx > 0.5) (mx < 0 ? onUndo : onShare)();
      void settle();
    },
    { axis: 'x', filterTaps: true, rubberband: true },
  );

  return (
    <motion.div {...(bind() as object)} style={{ x, touchAction: 'pan-y' }} className="swipe">
      <ReceiptCard r={r} fresh={fresh} chainOk={chainOk} />
    </motion.div>
  );
}

import { motion, useSpring } from 'motion/react';
import { useEffect } from 'react';
import type { Receipt } from '@receipts/core';

// Unexplained changes as a share of all recorded changes. The needle is a spring so it settles instead of jumping.
export default function Meter({ tape }: { tape: Receipt[] }) {
  const unexplained = tape.filter((r) => r.evidence === '?').length;
  const saved = tape.filter((r) => r.kind === 'action' && r.excluded.some((x) => x.reason === 'protected')).length;
  const ratio = tape.length ? unexplained / tape.length : 0;
  const angle = useSpring(-90, { stiffness: 140, damping: 14 });
  useEffect(() => angle.set(-90 + 180 * ratio), [angle, ratio]);
  return (
    <div
      className="meter"
      role="img"
      aria-label={`Ghost-o-meter: ${Math.round(ratio * 100)}% of recorded changes are unexplained. Protected devices saved ${saved} times.`}
    >
      <div className="dial">
        <motion.i style={{ rotate: angle }} />
      </div>
      <div>
        <b>Ghost-o-meter</b>
        <small className="dim">{Math.round(ratio * 100)}% unexplained</small>
        {saved > 0 && <small className="mint">Protected devices saved {saved}×</small>}
      </div>
    </div>
  );
}

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { useScene } from './store.ts';

// A thin ring over the device that pulses once per detected period (a 60 minute cycle ticks every 2 seconds here).
export default function CycleRing() {
  const cycle = useScene((s) => s.cycle);
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current || !cycle) return;
    const secs = cycle.periodMin / 30;
    const phase = (clock.elapsedTime % secs) / secs;
    ring.current.scale.setScalar(1 + 0.3 * Math.exp(-phase * 9));
  });
  const at = cycle && DEVICE_POS[cycle.id];
  if (!cycle || !at) return null;
  return (
    <mesh ref={ring} position={[at[0], at[1] + 2.4, at[2]]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.9, 0.03, 8, 48]} />
      <meshStandardMaterial color={P.ghost} emissive={P.shield} emissiveIntensity={2.4} toneMapped={false} />
    </mesh>
  );
}

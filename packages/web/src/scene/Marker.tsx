import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { useScene, type MarkTone } from './store.ts';

const COLOR: Record<MarkTone, string> = { act: P.lamp, ask: P.shield, ghost: '#7CFFB2', fence: '#FF6B88' };
const FADE_S = 0.6;

// A pillar of light with a spinning ring and a floating diamond: the "look here" marker from an open-world map.
function One({ id, until, tone }: { id: string; until: number; tone: MarkTone }) {
  const at = DEVICE_POS[id];
  const group = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const gem = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const left = (until - performance.now()) / 1000;
    const k = Math.max(0, Math.min(1, left / FADE_S));
    if (group.current) group.current.scale.set(k, 1, k);
    if (beam.current) (beam.current.material as MeshBasicMaterial).opacity = (0.16 + Math.sin(t * 4) * 0.05) * k;
    if (ring.current) ring.current.rotation.z = t * 2.2;
    if (gem.current) {
      gem.current.position.y = 3.6 + Math.sin(t * 3) * 0.18;
      gem.current.rotation.y = t * 2.5;
    }
  });
  if (!at) return null;
  const color = COLOR[tone];
  return (
    <group ref={group} position={[at[0], at[1], at[2]]}>
      <mesh ref={beam} position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 4.4, 24, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.2} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.035, 8, 40]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh ref={gem} position={[0, 3.6, 0]}>
        <octahedronGeometry args={[0.24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={3} toneMapped={false} />
      </mesh>
    </group>
  );
}

export default function Markers() {
  const marks = useScene((s) => s.marks);
  return Object.entries(marks).map(([id, m]) => <One key={`${id}-${m.until}`} id={id} until={m.until} tone={m.tone} />);
}

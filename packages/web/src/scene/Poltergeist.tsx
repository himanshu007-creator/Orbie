import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { useHem } from './Tally3D.tsx';

// A translucent second ghost hovers at each haunted device and wobbles while it works.
function One({ id }: { id: string }) {
  const at = DEVICE_POS[id];
  const group = useRef<Group>(null);
  const { geo, ripple } = useHem();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) {
      group.current.position.y = (at?.[1] ?? 0) + 1.7 + Math.sin(t * 2) * 0.1;
      group.current.rotation.z = Math.sin(t * 9) * 0.12;
    }
    ripple(t, 0.06);
  });
  if (!at) return null;
  return (
    <group ref={group} position={[at[0] - 0.7, at[1] + 1.7, at[2] + 0.4]} scale={0.5}>
      <mesh geometry={geo}>
        <meshStandardMaterial
          color={P.ghost}
          emissive={P.shield}
          emissiveIntensity={0.9}
          transparent
          opacity={0.4}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <Sparkles count={10} scale={[2, 2.4, 2]} position={[0, 0.6, 0]} size={4} speed={1} color={P.ghost} />
    </group>
  );
}

export default function Poltergeists({ ids }: { ids: ReadonlySet<string> }) {
  return [...ids].slice(0, 3).map((id) => <One key={id} id={id} />);
}

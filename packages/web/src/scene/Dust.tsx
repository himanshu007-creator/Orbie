import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';

const PETALS = 120;

// 120 petals share one draw call: each drifts down in a slow spiral and respawns above the house.
function Petals() {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const petals = useMemo(
    () =>
      Array.from({ length: PETALS }, () => ({
        x: (Math.random() - 0.5) * 18,
        y: Math.random() * 12 - 2,
        z: (Math.random() - 0.5) * 14,
        s: 0.3 + Math.random() * 0.5,
        p: Math.random() * 6,
      })),
    [],
  );
  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    petals.forEach((q, i) => {
      q.y -= q.s * dt;
      if (q.y < -4) q.y = 10;
      const t = clock.elapsedTime * 0.6 + q.p;
      dummy.position.set(q.x + Math.sin(t) * 0.8, q.y, q.z + Math.cos(t) * 0.8);
      dummy.rotation.set(t * 1.3, t, t * 0.7);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PETALS]} frustumCulled={false}>
      <planeGeometry args={[0.14, 0.09]} />
      <meshBasicMaterial color="#FFB3D1" side={2} transparent opacity={0.85} />
    </instancedMesh>
  );
}

export default function Dust({ petals }: { petals: boolean }) {
  return (
    <>
      <Sparkles
        count={60}
        scale={[16, 7, 12]}
        position={[0.5, 2, 0.5]}
        size={2.4}
        speed={0.25}
        color="#EDE4FF"
        opacity={0.7}
      />
      {petals && <Petals />}
    </>
  );
}

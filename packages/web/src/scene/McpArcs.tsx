import { QuadraticBezierLine } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Html } from './Html.tsx';
import { useRef } from 'react';
import { Vector3, type Mesh } from 'three';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { scene, useScene } from './store.ts';
import { tallyPos } from './Tally3D.tsx';

const mid = new Vector3();
const end = new Vector3();

// One arc from Tally to a device, with a pulse travelling along it: real MCP traffic, made visible.
function Arc({ id }: { id: string }) {
  const line = useRef<{ setPoints(a: Vector3, b: Vector3, c: Vector3): void }>(null);
  const pulse = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const at = DEVICE_POS[id];
    if (!at) return;
    end.set(at[0], at[1] + 1.1, at[2]);
    mid
      .copy(tallyPos)
      .add(end)
      .multiplyScalar(0.5)
      .setY(Math.max(tallyPos.y, end.y) + 1);
    line.current?.setPoints(tallyPos, end, mid);
    const t = (clock.elapsedTime * 0.9) % 1;
    const p = pulse.current;
    if (p)
      p.position
        .copy(tallyPos)
        .multiplyScalar((1 - t) ** 2)
        .addScaledVector(mid, 2 * (1 - t) * t)
        .addScaledVector(end, t * t);
  });
  return (
    <>
      <QuadraticBezierLine
        ref={line as never}
        start={[0, 0, 0]}
        end={[0, 1, 0]}
        color={P.shield}
        lineWidth={2.5}
        transparent
        opacity={0.8}
      />
      <mesh ref={pulse}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshStandardMaterial color="#ffffff" emissive={P.shield} emissiveIntensity={3} toneMapped={false} />
      </mesh>
    </>
  );
}

export default function McpArcs() {
  const target = useScene((s) => s.target);
  const until = useScene((s) => s.arcsUntil);
  const tool = useScene((s) => s.lastTool);
  const live = useRef(false);
  useFrame(() => {
    const now = performance.now() < scene.get().arcsUntil;
    if (now !== live.current) {
      live.current = now;
      scene.set((s) => ({ arcsUntil: s.arcsUntil })); // nudge subscribers so the chip hides when time is up
    }
  });
  if (performance.now() > until) return null;
  return (
    <>
      {target?.slice(0, 6).map((id) => (
        <Arc key={id} id={id} />
      ))}
      <Html position={[tallyPos.x, tallyPos.y + 1.9, tallyPos.z]} center>
        <span className="chip3d mono">{tool}</span>
      </Html>
    </>
  );
}

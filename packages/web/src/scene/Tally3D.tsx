import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { LatheGeometry, MathUtils, Vector2, Vector3, type BufferAttribute, type Group, type Mesh } from 'three';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { scene, useScene } from './store.ts';

/** Where Tally is right now, shared so the arcs can start from her. */
export const tallyPos = new Vector3(-0.5, 3.4, 1);

const PROFILE = [
  [0, 0],
  [0.5, 0.03],
  [0.54, 0.25],
  [0.52, 0.8],
  [0.44, 1.18],
  [0.26, 1.4],
  [0, 1.46],
].map(([x, y]) => new Vector2(x, y));

/** Ghost body: a lathe with a hem that ripples. Both Tally and the poltergeists use it. */
export function ghostGeometry() {
  return new LatheGeometry(PROFILE, 28);
}

// The torn hem is the lowest rim of vertices; moving only those keeps the rest of the body rigid.
export function useHem() {
  const geo = useMemo(() => ghostGeometry(), []);
  const base = useMemo(() => Float32Array.from((geo.attributes.position as BufferAttribute).array), [geo]);
  return {
    geo,
    ripple(t: number, amp: number) {
      const pos = geo.attributes.position as BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y0 = base[i * 3 + 1]!;
        if (y0 > 0.3) continue;
        const angle = Math.atan2(base[i * 3 + 2]!, base[i * 3]!);
        pos.setY(i, y0 + Math.sin(angle * 7 + t * 3) * amp * (1 - y0 / 0.3));
      }
      pos.needsUpdate = true;
    },
  };
}

export default function Tally3D() {
  const mood = useScene((s) => s.mascot);
  const speech = useScene((s) => s.speech);
  const group = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const { geo, ripple } = useHem();

  useFrame(({ camera, clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const calm = document.documentElement.dataset.calm === 'true';
    const target = scene.get().target?.[0];
    const at = target ? DEVICE_POS[target] : undefined;
    // She flies to the device being acted on and hovers beside it; idle, she rests over the house.
    const goal = at ? new Vector3(at[0] + 0.9, at[1] + 2.1, at[2] + 0.9) : new Vector3(-0.5, 3.4, 1);
    tallyPos.set(
      MathUtils.damp(tallyPos.x, goal.x, 3, dt),
      MathUtils.damp(tallyPos.y, goal.y, 3, dt),
      MathUtils.damp(tallyPos.z, goal.z, 3, dt),
    );
    const bounce = mood === 'happy' && !calm ? Math.abs(Math.sin(t * 6)) * 0.25 : 0;
    g.position.set(tallyPos.x, tallyPos.y + (calm ? 0 : Math.sin(t * 1.5) * 0.12) + bounce, tallyPos.z);
    g.rotation.y = MathUtils.damp(
      g.rotation.y,
      Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z),
      4,
      dt,
    );
    g.rotation.z = MathUtils.damp(g.rotation.z, mood === 'unsure' ? -0.14 : 0, 6, dt);
    ripple(t, calm ? 0 : mood === 'thinking' ? 0.1 : 0.04);
    if (eyes.current) {
      eyes.current.position.x = mood === 'thinking' ? Math.sin(t * 4) * 0.05 : 0;
      eyes.current.scale.y = MathUtils.damp(
        eyes.current.scale.y,
        mood === 'sleepy' ? 0.25 : mood === 'listening' ? 1.3 : 1,
        8,
        dt,
      );
    }
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
  });

  return (
    <group ref={group} scale={0.9}>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color={P.ghost} emissive={P.shield} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
      <group ref={eyes} position={[0, 0.95, 0]}>
        {[-0.17, 0.17].map((x) => (
          <mesh key={x} position={[x, 0, 0.44]}>
            <sphereGeometry args={[0.08, 12, 10]} />
            <meshStandardMaterial color="#15101F" />
          </mesh>
        ))}
      </group>
      {mood === 'listening' && (
        <mesh ref={ring} position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.8, 0.02, 8, 40]} />
          <meshStandardMaterial color={P.shield} emissive={P.shield} emissiveIntensity={2} toneMapped={false} />
        </mesh>
      )}
      {speech && (
        <Html position={[0, 2.35, 0]} center zIndexRange={[15, 0]}>
          <div className="bubble">
            <p>{speech.text}</p>
            {speech.meta && <small className="mono">{speech.meta}</small>}
          </div>
        </Html>
      )}
      {mood === 'unsure' && (
        <Html position={[0.6, 1.6, 0]} center>
          <span className="chip3d">?</span>
        </Html>
      )}
    </group>
  );
}

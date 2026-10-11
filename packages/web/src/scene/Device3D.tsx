import { Sparkles, useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Html } from './Html.tsx';
import { useRef, useState } from 'react';
import { MathUtils, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import { isOn } from '../ui/format.ts';
import type { LiveDevice } from '../ui/types.ts';
import { DEVICE_POS } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import { styleOf } from '@receipts/core';
import { RECIPES, type Part } from './recipes.ts';
import { scene, useScene } from './store.ts';

const GLOW_ON = 2.2;

function Geometry({ part }: { part: Part }) {
  const [a = 1, b = 1, c = 1] = part.size;
  if (part.shape === 'box') return <boxGeometry args={[a, b, c]} />;
  if (part.shape === 'cyl') return <cylinderGeometry args={[a, a, b, 20]} />;
  return <sphereGeometry args={[a, 20, 16]} />;
}

// The shield pops into a translucent dome when the policy fences this device: 0 to 1.15 to 1 over 400 ms.
function Dome({ id }: { id: string }) {
  const started = useScene((s) => s.domes[id]);
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = started ? (performance.now() - started) / 1000 : 99;
    const k = t < 0.2 ? t / 0.2 : t < 0.4 ? 1.15 - 0.15 * ((t - 0.2) / 0.2) : 1;
    m.visible = t < 2.4;
    m.scale.setScalar(Math.max(0.001, k * (t > 2 ? 1 - (t - 2) / 0.4 : 1)));
  });
  return (
    <mesh ref={ref} position={[0, 0.7, 0]} visible={false}>
      <sphereGeometry args={[1.1, 24, 16]} />
      <meshStandardMaterial
        color={P.shield}
        transparent
        opacity={0.25}
        emissive={P.shield}
        emissiveIntensity={0.8}
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  );
}

// One component renders any device: the recipe is data, the state comes from the same store the 2D house reads.
export default function Device3D({ device, onSelect }: { device: LiveDevice; onSelect(d: LiveDevice): void }) {
  const recipe = RECIPES[styleOf(device)];
  const at = DEVICE_POS[device.id];
  const group = useRef<Group>(null);
  const mats = useRef<(MeshStandardMaterial | null)[]>([]);
  const needle = useRef<Group>(null);
  const hover = useRef(1);
  const [hot, setHot] = useState(false);
  useCursor(hot);
  const on = isOn(device.state);
  const phase = useRef(Math.random() * 6);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + phase.current;
    recipe?.parts.forEach((part, i) => {
      const m = mats.current[i];
      if (!m || !part.glow) return;
      const live = recipe.fx === 'lock' ? 1.6 : on ? GLOW_ON : 0;
      const shimmer = on && recipe.flicker ? 1 + recipe.flicker * Math.sin(t * 23) : 1;
      const breathe = on && recipe.fx === 'breathe' ? 0.75 + 0.25 * Math.sin(t * 1.3) : 1;
      m.emissiveIntensity = MathUtils.damp(m.emissiveIntensity, live * shimmer * breathe, 8, dt);
      if (recipe.fx === 'lock') m.emissive.set(device.state === 'locked' ? P.locked : P.unlocked);
    });
    const g = group.current;
    if (!g) return;
    const calm = document.documentElement.dataset.calm === 'true';
    g.rotation.z = recipe?.fx === 'light' && !calm ? Math.sin(t * 1.1) * 0.03 : 0;
    hover.current = MathUtils.damp(hover.current, hot ? 1.06 : 1, 10, dt);
    // A device added in the wizard drops in with a damped bounce.
    const age = (performance.now() - (scene.get().born[device.id] ?? -1e9)) / 1000;
    const drop = age < 0.8 ? 1 + Math.sin(age * 14) * 0.35 * (1 - age / 0.8) - (1 - Math.min(1, age / 0.15)) : 1;
    g.scale.setScalar(hover.current * Math.max(0.01, drop));
    if (needle.current) needle.current.rotation.z = MathUtils.damp(needle.current.rotation.z, on ? -0.9 : 0.9, 4, dt);
  });

  if (!recipe || !at) return null;
  return (
    <group
      position={at}
      onPointerOver={(e) => (e.stopPropagation(), setHot(true), scene.set({ hover: device.id }))}
      onPointerOut={() => (setHot(false), scene.set({ hover: undefined }))}
      onClick={(e) => (e.stopPropagation(), onSelect(device))}
    >
      <group ref={group}>
        {recipe.parts.map((part, i) => {
          const mesh = (
            <mesh key={i} position={part.pos} rotation={part.rot} castShadow={!part.glow}>
              <Geometry part={part} />
              <meshStandardMaterial
                ref={(m) => void (mats.current[i] = m)}
                color={part.color}
                emissive={part.glow ?? '#000000'}
                emissiveIntensity={0}
                toneMapped={!part.glow}
                roughness={0.7}
              />
            </mesh>
          );
          return part.pivot ? (
            <group key={i} ref={needle} position={part.pivot}>
              {mesh}
            </group>
          ) : (
            mesh
          );
        })}
        {recipe.fx === 'steam' && on && (
          <Sparkles count={6} scale={[0.3, 0.9, 0.3]} position={[0, 0.8, 0]} size={3} speed={0.6} color="#ffffff" />
        )}
        {styleOf(device) === 'heater' && on && (
          <Sparkles count={8} scale={[0.7, 0.6, 0.2]} position={[0, 0.9, 0.1]} size={2} speed={0.8} color={P.heater} />
        )}
      </group>
      {device.protected && (
        <mesh position={[0, 2.0, 0]} rotation={[0, 0.6, 0]}>
          <octahedronGeometry args={[0.13]} />
          <meshStandardMaterial color={P.shield} emissive={P.shield} emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
      )}
      {device.protected && <Dome id={device.id} />}
      {hot && (
        <Html position={[0, 2.3, 0]} center className="chip3d" style={{ pointerEvents: 'none' }}>
          {device.name} · {device.state}
        </Html>
      )}
    </group>
  );
}

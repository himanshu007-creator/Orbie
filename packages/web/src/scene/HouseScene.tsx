import { AdaptiveDpr, ContactShadows, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { isOn } from '../ui/format.ts';
import type { LiveDevice } from '../ui/types.ts';
import { useEffect } from 'react';
import type { Bus } from '../game/events.ts';
import CycleRing from './CycleRing.tsx';
import Device3D from './Device3D.tsx';
import { Html, overlay } from './Html.tsx';
import Dust from './Dust.tsx';
import McpArcs from './McpArcs.tsx';
import Markers from './Marker.tsx';
import Poltergeists from './Poltergeist.tsx';
import Tally3D from './Tally3D.tsx';
import { createDirector } from './director.ts';
import { DEVICE_POS, ROOMS, SHOTS, roomOf } from './layout.ts';
import { PALETTE as P } from './palette.ts';
import Room from './Room.tsx';
import { Rig } from './Rig.tsx';
import { flyToDevice, flyToRoom } from './shots.ts';
import Sky from './Sky.tsx';
import { degrade, flyTo, noteInput, scene, useScene } from './store.ts';
import { Vector3, type Camera, type Object3D } from 'three';

export interface SceneActions {
  toggle(d: LiveDevice): void;
  why(d: LiveDevice): void;
  timeline(): void;
}

/** Tells the page the scene is really on screen, so the splash can lift. */
function FirstFrame() {
  useFrame(() => void (!scene.get().rendered && scene.set({ rendered: true })));
  return null;
}

// The real point light follows the camera into the focused room; every other glow is emissive plus bloom.
function FocusLight({ devices }: { devices: LiveDevice[] }) {
  const focus = useScene((s) => s.focusRoom);
  const room = roomOf(focus ?? '');
  const lit = devices.some((d) => d.room === focus && d.kind === 'light' && isOn(d.state));
  if (!room || !lit) return null;
  const [x, y, z] = room.center;
  return <pointLight position={[x, y + 2, z]} color={P.lamp} intensity={8} distance={8} decay={2} />;
}

// The controls follow the device on screen but never leave it: they stay clear of the top bar and the dock whatever
// the camera is doing.
const PANEL = { halfWidth: 190, halfHeight: 36, top: 76, bottom: 190, side: 16, lift: 64 };
const keepInView = (anchor: Object3D, camera: Camera, size: { width: number; height: number }): [number, number] => {
  const v = anchor.getWorldPosition(new Vector3()).project(camera);
  const x = ((v.x + 1) / 2) * size.width;
  const y = ((1 - v.y) / 2) * size.height - PANEL.lift;
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), n));
  return [
    clamp(x, PANEL.halfWidth + PANEL.side, size.width - PANEL.halfWidth - PANEL.side),
    clamp(y, PANEL.top + PANEL.halfHeight, size.height - PANEL.bottom - PANEL.halfHeight),
  ];
};

function Popover({ devices, actions }: { devices: LiveDevice[]; actions: SceneActions }) {
  const id = useScene((s) => s.selected);
  const d = devices.find((x) => x.id === id);
  const at = id ? DEVICE_POS[id] : undefined;
  if (!d || !at) return null;
  return (
    <Html position={[at[0], at[1] + 0.9, at[2]]} center zIndexRange={[20, 0]} calculatePosition={keepInView}>
      <div className="pop3d" role="group" aria-label={`${d.name} actions`}>
        <b>{d.name}</b>
        <span className="mono">{d.state}</span>
        <button type="button" onClick={() => actions.toggle(d)}>
          Toggle
        </button>
        <button type="button" onClick={() => actions.why(d)}>
          Why?
        </button>
        <button type="button" onClick={actions.timeline}>
          Timeline
        </button>
      </div>
    </Html>
  );
}

interface Props {
  devices: LiveDevice[];
  ghostIds: ReadonlySet<string>;
  calm: boolean;
  actions: SceneActions;
  bus: Bus;
}

export default function HouseScene({ devices, ghostIds, calm, actions, bus }: Props) {
  const tier = useScene((s) => s.tier);
  useScene((s) => s.layoutVersion); // re-render rooms and devices when the home's layout is replaced
  const selected = useScene((s) => s.selected);
  const selectedRoom = devices.find((d) => d.id === selected)?.room;

  // The director turns tool calls into camera moves; any manual input makes it stand down for a few seconds.
  useEffect(() => {
    const director = createDirector({ calm: () => calm });
    return bus.onCall(director.onCall);
  }, [bus, calm]);
  return (
    <Canvas
      className="scene3d"
      dpr={tier >= 2 ? [1, 1.75] : 1}
      camera={{ fov: 38, position: [0, 24, 2] }}
      shadows="basic"
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      aria-hidden
      onDoubleClick={() => flyTo(SHOTS.overview(), calm)}
      onPointerMissed={() => scene.set({ selected: undefined })}
      onCreated={({ gl }) => (overlay.current = gl.domElement.parentElement)}
    >
      <FirstFrame />
      <PerformanceMonitor onDecline={degrade} />
      <AdaptiveDpr pixelated />
      <Sky />
      <fog attach="fog" args={[P.fog, 18, 60]} />
      <hemisphereLight args={['#EBDDFF', '#8E5FC0', 1.0]} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={1.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
      />
      <FocusLight devices={devices} />
      {ROOMS.map((r) => (
        <Room key={r.id} room={r} active={r.id === selectedRoom} onPick={(id) => (noteInput(), flyToRoom(id, calm))} />
      ))}
      {devices.map((d) => (
        <Device3D
          key={d.id}
          device={d}
          onSelect={(x) => (noteInput(), scene.set({ selected: x.id }), flyToDevice(x.id, x.room, calm))}
        />
      ))}
      <Popover devices={devices} actions={actions} />
      <Tally3D />
      <McpArcs />
      <Markers />
      <CycleRing />
      {tier > 0 && !calm && <Poltergeists ids={ghostIds} />}
      {tier > 0 && !calm && <Dust petals={tier >= 2} />}
      <ContactShadows
        position={[0.5, -3.3, 0.5]}
        scale={26}
        blur={2.8}
        opacity={0.45}
        far={6}
        frames={1}
        color="#2A1B52"
      />
      <Rig calm={calm} />
      {tier >= 3 && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1} />
          <Vignette offset={0.25} darkness={0.6} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

import { CameraControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type ElementRef } from 'react';
import { MathUtils } from 'three';
import { sfx } from '../ui/sfx.ts';
import { ROOMS } from './layout.ts';
import { flyToOverview, flyToRoom, stepRoom } from './shots.ts';
import { noteInput, scene, useScene } from './store.ts';

const OVERVIEW_AZIMUTH = Math.atan2(11, 14.5);
/** Distance from the target beyond which the whole house is in view and room pills are useful. */
const PILL_DISTANCE = 9;

// CameraControls does the smoothing; this component only decides where it should look, and lets the user win.
export function Rig({ calm }: { calm: boolean }) {
  const ref = useRef<ElementRef<typeof CameraControls>>(null);
  const shot = useScene((s) => s.shot);
  const pointer = useRef({ x: 0, y: 0 });
  const parallax = useRef({ x: 0, y: 0 });
  const focal = useRef(0);

  useEffect(() => {
    if (shot.n > 1 && !shot.cut && !calm) sfx.whoosh();
    ref.current?.setLookAt(...shot.pos, ...shot.target, !shot.cut && !calm);
  }, [shot, calm]);

  // First load: a 2.5 s fly-in from above; any input cuts straight to the overview.
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.smoothTime = calm ? 0.01 : 1.1;
    flyToOverview(calm);
    const settle = window.setTimeout(() => (c.smoothTime = 0.35), 2500);
    const skip = () => {
      c.smoothTime = 0.35;
      noteInput();
    };
    c.addEventListener('controlstart', skip);
    return () => {
      clearTimeout(settle);
      c.removeEventListener('controlstart', skip);
    };
  }, [calm]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
      const n = Number(e.key);
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      // The landing page has its own arrow keys (up and down move between sections); rooms are for the app.
      const inApp = location.hash !== '' && location.hash !== '#/';
      if (e.key === '0') flyToOverview(calm);
      else if (n >= 1 && n <= ROOMS.length) flyToRoom(ROOMS[n - 1]!.id, calm);
      else if (inApp && e.key === 'ArrowRight') stepRoom(1, calm);
      else if (inApp && e.key === 'ArrowLeft') stepRoom(-1, calm);
      else if (e.key === 'Escape') scene.set({ selected: undefined });
      else return;
      noteInput();
    };
    const onMove = (e: PointerEvent) =>
      (pointer.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 });
    addEventListener('keydown', onKey);
    addEventListener('pointermove', onMove);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointermove', onMove);
    };
  }, [calm]);

  useFrame((state, dt) => {
    const c = ref.current;
    if (!c) return;
    // The house slides sideways to make room for whatever is open; on phones it stays centred.
    focal.current = MathUtils.damp(
      focal.current,
      innerWidth > 760 ? scene.get().focal + (scene.get().drawer ? -1.2 : 0) : 0,
      4,
      dt,
    );
    const base = focal.current;
    // Pills are for the whole-house view only: any room shot hides them, however far the camera stands back.
    const far = c.distance >= PILL_DISTANCE && !scene.get().focusRoom;
    if (far !== scene.get().overview) scene.set({ overview: far });
    if (calm) return void c.setFocalOffset(base, 0, 0, false);
    const shaking = performance.now() - (scene.get().shakeAt ?? -1e9) < 400;
    const jolt = shaking ? Math.sin(state.clock.elapsedTime * 70) * 0.06 : 0;
    // About 0.3 m of drift toward the pointer, lerped. The house sits left of the glass panels on wide screens.
    parallax.current.x = MathUtils.damp(parallax.current.x, pointer.current.x * 0.6, 3, dt);
    parallax.current.y = MathUtils.damp(parallax.current.y, pointer.current.y * 0.4, 3, dt);
    c.setFocalOffset(base + parallax.current.x * 0.5 + jolt, -parallax.current.y * 0.5 + jolt, 0, false);
    if (scene.get().orbit || performance.now() - scene.get().lastUserInput > 20_000)
      void c.rotate(Math.cos(state.clock.elapsedTime * 0.15) * dt * 0.1, 0, false);
  });

  return (
    <CameraControls
      ref={ref}
      makeDefault
      smoothTime={0.35}
      minDistance={3}
      maxDistance={28}
      minPolarAngle={0.5}
      maxPolarAngle={1.35}
      minAzimuthAngle={OVERVIEW_AZIMUTH - 0.9}
      maxAzimuthAngle={OVERVIEW_AZIMUTH + 0.9}
    />
  );
}

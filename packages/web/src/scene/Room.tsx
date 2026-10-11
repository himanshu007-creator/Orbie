import { Html } from './Html.tsx';

import { PALETTE as P } from './palette.ts';
import { useScene } from './store.ts';
import type { Wall } from '@receipts/core';
import { ROOM_NAMES, type RoomSpec, type Vec3 } from './layout.ts';

const WALL_H = 1.2;
const T = 0.15;

// Static geometry never moves, so its matrix is computed once.
function Block({ pos, size, color }: { pos: Vec3; size: Vec3; color: string }) {
  return (
    <mesh position={pos} matrixAutoUpdate={false} onUpdate={(m) => m.updateMatrix()} receiveShadow castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

const wallBox = (w: Wall, [cx, cy, cz]: Vec3, [sx, sz]: [number, number]): { pos: Vec3; size: Vec3 } =>
  w === 'back'
    ? { pos: [cx, cy + WALL_H / 2, cz - sz / 2], size: [sx, WALL_H, T] }
    : { pos: [cx + (w === 'left' ? -sx / 2 : sx / 2), cy + WALL_H / 2, cz], size: [T, WALL_H, sz] };

export default function Room({ room, active, onPick }: { room: RoomSpec; active: boolean; onPick(id: string): void }) {
  const [x, y, z] = room.center;
  const [w, d] = room.size;
  const overview = useScene((s) => s.overview);
  const floor = room.id === 'basement' ? P.basementFloor : P.floor;
  return (
    <group>
      <Block pos={[x, y - 0.15, z]} size={[w, 0.3, d]} color={floor} />
      <Block pos={[x, y - 0.42, z]} size={[w - 0.3, 0.24, d - 0.3]} color="#6A3FA0" />
      {room.walls.map((wall) => {
        const b = wallBox(wall, room.center, room.size);
        return <Block key={wall} pos={b.pos} size={b.size} color={P.wall} />;
      })}
      {/* Always mounted and only faded: drei's Html tears down its own React root on unmount, which races on quick toggles. */}
      <Html position={[x, y + 2.6, z]} center zIndexRange={[5, 0]}>
        <button
          type="button"
          className="chip3d room"
          data-active={active}
          data-hidden={!overview}
          tabIndex={overview ? 0 : -1}
          onClick={() => onPick(room.id)}
        >
          {ROOM_NAMES[room.id] ?? room.id.replace(/_/g, ' ')}
        </button>
      </Html>
    </group>
  );
}

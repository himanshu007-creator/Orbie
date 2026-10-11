import { Lightbulb, Lock, LockOpen, MapPin, Plug, Shield, Thermometer, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import type { Device, Power } from '@receipts/core';
import { isOn } from './format.ts';

export type LiveDevice = Device & { state: Power };

const ROOMS = ['living', 'bedroom', 'hallway', 'kitchen', 'basement'] as const;
const ICON = (d: LiveDevice): LucideIcon =>
  d.kind === 'light'
    ? Lightbulb
    : d.kind === 'plug'
      ? Plug
      : d.kind === 'climate'
        ? Thermometer
        : d.state === 'locked'
          ? Lock
          : LockOpen;

function DeviceButton({
  d,
  ghost,
  onTap,
  onWhy,
}: {
  d: LiveDevice;
  ghost: boolean;
  onTap(d: LiveDevice): void;
  onWhy(d: LiveDevice): void;
}) {
  const timer = useRef(0);
  const held = useRef(false);
  const Icon = ICON(d);
  // Tap acts, long-press asks why; the W key does the same for keyboard users.
  return (
    <button
      type="button"
      className="dev"
      data-on={isOn(d.state)}
      data-ghost={ghost}
      aria-label={`${d.name}, ${d.state}${d.protected ? ', protected' : ''}${ghost ? ', unexplained changes' : ''}. Press W to ask why.`}
      onPointerDown={() => {
        held.current = false;
        timer.current = window.setTimeout(() => ((held.current = true), onWhy(d)), 500);
      }}
      onPointerUp={() => clearTimeout(timer.current)}
      onPointerLeave={() => clearTimeout(timer.current)}
      onClick={() => !held.current && onTap(d)}
      onKeyDown={(e) => e.key.toLowerCase() === 'w' && onWhy(d)}
    >
      <Icon size={20} aria-hidden />
      <span className="dev-name">{d.name}</span>
      <span className="dev-state">{d.state}</span>
      {d.protected && <Shield size={12} className="dev-shield" aria-label="protected" />}
    </button>
  );
}

export function House({
  devices,
  ghostIds,
  room,
  onTap,
  onWhy,
}: {
  devices: LiveDevice[];
  ghostIds: ReadonlySet<string>;
  room: string;
  onTap(d: LiveDevice): void;
  onWhy(d: LiveDevice): void;
}) {
  return (
    <div className="house">
      {ROOMS.map((r) => (
        <section key={r} className="room" data-room={r} aria-label={r}>
          <h3>
            {r}
            {r === room && (
              <span className="speaker">
                <MapPin size={12} aria-hidden /> speaker
              </span>
            )}
          </h3>
          <div className="room-devs">
            {devices
              .filter((d) => d.room === r)
              .map((d) => (
                <DeviceButton key={d.id} d={d} ghost={ghostIds.has(d.id)} onTap={onTap} onWhy={onWhy} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

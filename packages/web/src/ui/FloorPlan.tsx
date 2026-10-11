import { easeCubicOut, easeSinOut } from 'd3-ease';
import { interpolateRgb } from 'd3-interpolate';
import { scaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import 'd3-transition';
import { useEffect, useMemo, useRef } from 'react';
import type { Receipt } from '@receipts/core';
import { DEVICE_POS, ROOMS } from '../scene/layout.ts';
import { useScene } from '../scene/store.ts';
import { isOn } from './format.ts';
import { styleOf } from '@receipts/core';
import type { LiveDevice } from './types.ts';

interface Room {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Plan {
  rooms: Room[];
  pos: Record<string, [number, number]>;
  speaker: [number, number];
}

const W = 840;
const H = 560;
const PAD = 24;

// The 2D plan is the 3D layout seen from above, scaled to fit, so both views always show the same home.
function planOf(speakerRoom: string): Plan {
  if (!ROOMS.length) return { rooms: [], pos: {}, speaker: [W / 2, H / 2] };
  const xs = ROOMS.flatMap((r) => [r.center[0] - r.size[0] / 2, r.center[0] + r.size[0] / 2]);
  const zs = ROOMS.flatMap((r) => [r.center[2] - r.size[1] / 2, r.center[2] + r.size[1] / 2]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = Math.min((W - 2 * PAD) / (x1 - x0), (H - 2 * PAD) / (z1 - z0));
  const px = (x: number) => W / 2 + (x - (x0 + x1) / 2) * k;
  const py = (z: number) => H / 2 + (z - (z0 + z1) / 2) * k;
  const rooms = ROOMS.map((r) => ({
    id: r.id,
    x: px(r.center[0] - r.size[0] / 2),
    y: py(r.center[2] - r.size[1] / 2),
    w: r.size[0] * k,
    h: r.size[1] * k,
  }));
  const home = rooms.find((r) => r.id === speakerRoom) ?? rooms[0]!;
  return {
    rooms,
    // Wall-mounted devices sit a little inside the room so their labels clear its title.
    pos: Object.fromEntries(
      Object.entries(DEVICE_POS).map(([id, [x, , z]]) => [id, [px(x), py(z) + 16] as [number, number]]),
    ),
    speaker: [home.x + home.w * 0.75, home.y + home.h * 0.7],
  };
}
const ICON: Record<string, string> = {
  light: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3z',
  plug: 'M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  climate: 'M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z',
};
// "Living room lamp" in the Living room reads better as "lamp".
const short = (name: string, room: string) => name.replace(new RegExp(`^${room.replace(/_/g, ' ')} `, 'i'), '');
const calm = () => document.documentElement.dataset.calm === 'true';
const ms = (n: number) => (calm() ? 0 : n);

interface Props {
  devices: LiveDevice[];
  ghostIds: ReadonlySet<string>;
  room: string;
  tape: Receipt[];
  freshId?: string;
  busy: boolean;
  onTap(d: LiveDevice): void;
  onWhy(d: LiveDevice): void;
}

// React owns the structure and accessibility; d3 owns the motion (ripples, voice arcs, heat) and the colour scale.
export default function FloorPlan({ devices, ghostIds, room, tape, freshId, busy, onTap, onWhy }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const version = useScene((s) => s.layoutVersion);
  const plan = useMemo(() => planOf(room), [version, room]);
  const seen = useRef(new Map<string, string>());
  const press = useRef({ timer: 0, held: false });

  // Where did something change? A ring expands from the device: amber for on, dim for off, mint when nobody claims it.
  useEffect(() => {
    const fx = select(svg.current).select<SVGGElement>('.fp-fx');
    for (const d of devices) {
      const before = seen.current.get(d.id);
      seen.current.set(d.id, d.state);
      const at = plan.pos[d.id];
      if (before === undefined || before === d.state || !at) continue;
      fx.append('circle')
        .attr('class', `fp-ripple ${ghostIds.has(d.id) ? 'ghost' : isOn(d.state) ? 'on' : 'off'}`)
        .attr('cx', at[0])
        .attr('cy', at[1])
        .attr('r', 20)
        .transition()
        .duration(ms(900))
        .ease(easeCubicOut)
        .attr('r', 78)
        .style('opacity', 0)
        .remove();
    }
  }, [devices, ghostIds]);

  // Voice arcs: the command travels from the speaker to each device it changed. A fenced device gets stopped by a shield.
  const latest = tape.at(-1);
  useEffect(() => {
    if (!latest || latest.id !== freshId || latest.kind === 'observed') return;
    const fx = select(svg.current).select<SVGGElement>('.fp-fx');
    const arc = (to: [number, number], fenced: boolean, delay: number) => {
      const [sx, sy] = plan.speaker;
      const end: [number, number] = fenced ? [sx + (to[0] - sx) * 0.82, sy + (to[1] - sy) * 0.82] : to;
      const path = fx
        .append('path')
        .attr('class', `fp-arc ${fenced ? 'fenced' : ''}`)
        .attr('d', `M${sx},${sy} Q${(sx + end[0]) / 2},${Math.min(sy, end[1]) - 70} ${end[0]},${end[1]}`);
      const len = (path.node() as SVGPathElement).getTotalLength();
      path
        .attr('stroke-dasharray', len)
        .attr('stroke-dashoffset', len)
        .transition()
        .delay(ms(delay))
        .duration(ms(650))
        .ease(easeSinOut)
        .attr('stroke-dashoffset', 0)
        .transition()
        .duration(ms(500))
        .style('opacity', 0)
        .remove();
      if (fenced)
        fx.append('circle')
          .attr('class', 'fp-shield')
          .attr('cx', end[0])
          .attr('cy', end[1])
          .attr('r', 6)
          .style('opacity', 0)
          .transition()
          .delay(ms(delay + 600))
          .duration(ms(500))
          .style('opacity', 1)
          .attr('r', 20)
          .transition()
          .duration(ms(500))
          .style('opacity', 0)
          .remove();
    };
    latest.changes.forEach((c, i) => plan.pos[c.id] && arc(plan.pos[c.id]!, false, i * 90));
    latest.excluded
      .filter((x) => x.reason === 'protected')
      .forEach((x, i) => plan.pos[x.id] && arc(plan.pos[x.id]!, true, 200 + i * 90));
  }, [latest, freshId]);

  // Heat: rooms with more recorded activity glow more violet. A linear scale maps counts to a colour.
  useEffect(() => {
    const room_of = new Map(devices.map((d) => [d.id, d.room]));
    const counts = new Map<string, number>();
    for (const r of tape.slice(-24))
      for (const c of r.changes) counts.set(room_of.get(c.id) ?? '', (counts.get(room_of.get(c.id) ?? '') ?? 0) + 1);
    const heat = scaleLinear<string>()
      .domain([0, Math.max(4, ...counts.values())])
      .range(['#15101f', '#3b2a73'])
      .interpolate(interpolateRgb);
    select(svg.current)
      .selectAll<SVGRectElement, unknown>('.fp-room-bg')
      .transition()
      .duration(ms(600))
      .style('fill', function () {
        return heat(counts.get(this.dataset.room ?? '') ?? 0);
      });
  }, [tape, devices]);

  const tap = (d: LiveDevice) => () => !press.current.held && onTap(d);
  const down = (d: LiveDevice) => () => {
    press.current.held = false;
    press.current.timer = window.setTimeout(() => {
      press.current.held = true;
      onWhy(d);
    }, 500);
  };
  const up = () => clearTimeout(press.current.timer);

  return (
    <svg ref={svg} className="floorplan" viewBox="0 0 840 560" role="group" aria-label="Floor plan of the home">
      <defs>
        {[
          ['light', '#ffc857'],
          ['plug', '#9b6bff'],
          ['lock', '#5be6a8'],
          ['climate', '#6ab0ff'],
          ['grow', '#ff6bd6'],
          ['freezer', '#7fd6ff'],
        ].map(([k, c]) => (
          <radialGradient id={`fp-g-${k}`} key={k}>
            <stop offset="0" stopColor={c} stopOpacity="0.85" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern id="fp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="#2a2140" strokeWidth="0.5" />
        </pattern>
      </defs>
      <rect width="840" height="560" fill="url(#fp-grid)" opacity="0.6" />
      {plan.rooms.map((r) => (
        <g key={r.id} className="fp-room" data-active={r.id === room}>
          <rect className="fp-room-bg" data-room={r.id} x={r.x} y={r.y} width={r.w} height={r.h} rx="18" />
          <text className="fp-room-label" x={r.x + 18} y={r.y + 30}>
            {r.id}
          </text>
        </g>
      ))}
      <g
        className="fp-speaker"
        transform={`translate(${plan.speaker[0]} ${plan.speaker[1]})`}
        data-active={busy}
        aria-label="Speaker in the bedroom"
        role="img"
      >
        <circle className="fp-wave" r="26" />
        <circle className="fp-wave w2" r="26" />
        <circle r="17" className="fp-speaker-body" />
        <path d="M-6 -4v8h4l5 4V-8l-5 4zM9 -5a7 7 0 0 1 0 10" className="fp-icon" fill="none" />
      </g>
      <g className="fp-fx" aria-hidden />
      {devices.map((d) => {
        const at = plan.pos[d.id];
        if (!at) return null;
        const style = styleOf(d);
        const glow = style === 'grow' || style === 'freezer' ? style : d.kind;
        return (
          <g
            key={d.id}
            className="fp-dev"
            transform={`translate(${at[0]} ${at[1]})`}
            data-on={isOn(d.state)}
            data-ghost={ghostIds.has(d.id)}
            tabIndex={0}
            role="button"
            aria-label={`${d.name}, ${d.state}${d.protected ? ', protected' : ''}${ghostIds.has(d.id) ? ', unexplained changes' : ''}. Press W to ask why.`}
            onPointerDown={down(d)}
            onPointerUp={up}
            onPointerLeave={up}
            onClick={tap(d)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTap(d);
              }
              if (e.key.toLowerCase() === 'w') onWhy(d);
            }}
          >
            <circle className="fp-glow" r={d.kind === 'light' ? 58 : 44} fill={`url(#fp-g-${glow})`} />
            <circle className="fp-ghost-ring" r="26" />
            <circle className="fp-node" r="24" />
            <path className="fp-icon" d={ICON[d.kind]} transform="translate(-12 -12)" fill="none" />
            {d.protected && <path className="fp-prot" d="M28 -26l7 3v7c0 5-3 8-7 10-4-2-7-5-7-10v-7z" aria-hidden />}
            <text className="fp-name" y="46">
              {short(d.name, d.room)}
            </text>
            <text className="fp-state" y="60">
              {d.state}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

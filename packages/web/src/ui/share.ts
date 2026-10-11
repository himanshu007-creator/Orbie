import { DEVICES, Evidence, Kind, Power, type Receipt } from '@receipts/core';
import * as z from 'zod/v4';
import { STAMPS, stampFor } from './format.ts';

/** What leaves the device: an hour bucket, device kinds, the evidence grade and the verdict. No names, rooms or words. */
export const Redacted = z.object({
  hour: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:00Z$/),
  stamp: z.enum(STAMPS),
  evidence: Evidence,
  devices: z.array(z.object({ kind: Kind, to: Power })).max(14),
  fenced: z.number().int().min(0).max(14),
});
export type Redacted = z.infer<typeof Redacted>;

const KIND = new Map(DEVICES.map((d) => [d.id, d.kind]));

export const redact = (r: Receipt): Redacted => ({
  hour: `${r.ts.slice(0, 13)}:00Z`,
  stamp: stampFor(r),
  evidence: r.evidence,
  devices: r.changes.map((c) => ({ kind: KIND.get(c.id) ?? 'plug', to: c.to })),
  fenced: r.excluded.filter((x) => x.reason === 'protected').length,
});

const b64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (data: BodyInit, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Response(data).body!.pipeThrough(stream)).arrayBuffer());

// The payload lives in the URL fragment, which browsers never send to a server.
export const encode = async (r: Redacted) => b64(await pipe(JSON.stringify(r), new CompressionStream('deflate-raw')));
// A link is untrusted input that ends up inside an SVG, so it is parsed against the schema, never trusted.
export const decode = async (s: string): Promise<Redacted> =>
  Redacted.parse(
    JSON.parse(new TextDecoder().decode(await pipe(unb64(s) as BodyInit, new DecompressionStream('deflate-raw')))),
  );

export const linkFor = async (r: Redacted) => `${location.origin}${location.pathname}#/r/${await encode(r)}`;
export const fromHash = async (hash: string) =>
  hash.startsWith('#/r/') ? decode(hash.slice(4)).catch(() => undefined) : undefined;

export const altText = (r: Redacted) =>
  `Receipt stamped ${r.stamp.toLowerCase()} around ${r.hour.slice(11, 13)}:00 UTC. ` +
  `${r.devices.length} device${r.devices.length === 1 ? '' : 's'} changed${r.devices.length ? ` (${r.devices.map((d) => `${d.kind} ${d.to}`).join(', ')})` : ''}, ` +
  `${r.fenced} protected device${r.fenced === 1 ? '' : 's'} fenced. Evidence grade ${r.evidence}.`;

const STAMP_COLOR: Record<string, string> = {
  VERIFIED: '#177A41',
  FENCED: '#8F5300',
  UNEXPLAINED: '#C42B20',
  REFUSED: '#C42B20',
  PARTIAL: '#8F5300',
};

export function receiptSvg(r: Redacted, w: number, h: number) {
  const scale = Math.min(w / 540, h / 675) * 0.92;
  const rows = r.devices
    .slice(0, 6)
    .map(
      (d, i) =>
        `<text x="40" y="${200 + i * 36}" font-size="22">${d.kind.toUpperCase()}</text><text x="500" y="${200 + i * 36}" font-size="22" text-anchor="end">→ ${d.to}</text>`,
    );
  const color = STAMP_COLOR[r.stamp] ?? '#5B574C';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${altText(r)}">
<rect width="${w}" height="${h}" fill="#0B0814"/>
<g transform="translate(${(w - 540 * scale) / 2} ${(h - 675 * scale) / 2}) scale(${scale})" font-family="ui-monospace,Menlo,Consolas,monospace" fill="#14130F">
<rect width="540" height="675" rx="18" fill="#F7F4EC"/>
<text x="40" y="76" font-size="30" font-weight="700">RECEIPT</text>
<text x="500" y="76" font-size="20" text-anchor="end">${r.hour.slice(0, 10)} ${r.hour.slice(11, 13)}h UTC</text>
<line x1="40" y1="106" x2="500" y2="106" stroke="#5B574C" stroke-dasharray="6 6"/>
<text x="40" y="150" font-size="18" fill="#5B574C">DEVICES CHANGED</text>
${rows.join('\n')}
<text x="40" y="470" font-size="20">Protected devices fenced: ${r.fenced}</text>
<text x="40" y="504" font-size="20" fill="#5B574C">Evidence grade ${r.evidence}</text>
<g transform="translate(270 590) rotate(-6)"><rect x="-150" y="-36" width="300" height="72" rx="8" fill="none" stroke="${color}" stroke-width="5"/><text text-anchor="middle" y="12" font-size="34" font-weight="700" fill="${color}">${r.stamp}</text></g>
<text x="270" y="650" font-size="14" text-anchor="middle" fill="#5B574C">names and rooms redacted · receipts</text>
</g></svg>`;
}

export const SIZES = { story: [1080, 1350], card: [1200, 630] } as const;

export async function toPng(r: Redacted, [w, h]: readonly [number, number]) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([receiptSvg(r, w, h)], { type: 'image/svg+xml' }));
  img.src = url;
  await img.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  return new Promise<Blob>((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('PNG export failed'))), 'image/png'),
  );
}

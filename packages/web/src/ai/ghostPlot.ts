import * as z from 'zod/v4';
import type { Device, PhantomPlot } from '@receipts/core';
import type { Llm } from './llm.ts';

// Hauntings only ever touch things that are safe to flicker: never a lock, never a protected device.
export const hauntable = (devices: Device[]) => devices.filter((d) => d.kind !== 'lock' && !d.protected);

export const ghostPlotSchema = (ids: [string, ...string[]]) =>
  z.object({
    id: z.enum(ids),
    periodMin: z.number().int().min(30).max(120),
    count: z.number().int().min(4).max(10),
    title: z.string().max(40),
    story: z.string().max(140),
  });
export type GhostPlot = z.infer<ReturnType<typeof ghostPlotSchema>>;

/** The fallback haunting: the first light (or plug) of whichever home is open. */
export const presetFor = (devices: Device[]): GhostPlot => {
  const pool = hauntable(devices);
  const target = pool.find((d) => d.kind === 'light') ?? pool[0];
  if (!target) throw new Error('Add a light or a plug first, then there is something to haunt');
  return {
    id: target.id,
    periodMin: 60,
    count: 8,
    title: `The ${target.name} Haunt`,
    story: `Something cannot stop flicking the ${target.name.toLowerCase()}.`,
  };
};

/** Asks the model for a haunting, then validates it; anything off-script becomes the preset. */
export async function plotGhost(llm: Llm | undefined, devices: Device[]): Promise<GhostPlot> {
  const preset = presetFor(devices);
  if (!llm) return preset;
  const ids = hauntable(devices).map((d) => d.id) as [string, ...string[]];
  const ask = `Invent a playful smart-home ghost. Reply as JSON: {"id": one of ${ids.join(', ')}, "periodMin": 30-120, "count": 4-10, "title": short name, "story": one sentence}.`;
  try {
    const message = await llm([{ role: 'user', content: ask }], undefined, { json: true });
    const plot = ghostPlotSchema(ids).safeParse(JSON.parse(message.content ?? '{}'));
    return plot.success ? plot.data : preset;
  } catch {
    return preset;
  }
}

export const toPlot = ({ id, periodMin, count }: GhostPlot): PhantomPlot => ({ id, periodMin, count, jitterMin: 2 });

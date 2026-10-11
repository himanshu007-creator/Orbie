import * as z from 'zod/v4';
import { DEVICES, type PhantomPlot } from '@receipts/core';
import type { Llm } from './llm.ts';

const IDS = DEVICES.map((d) => d.id) as [string, ...string[]];

export const GhostPlot = z.object({
  id: z.enum(IDS),
  periodMin: z.number().int().min(30).max(120),
  count: z.number().int().min(4).max(10),
  title: z.string().max(40),
  story: z.string().max(140),
});
export type GhostPlot = z.infer<typeof GhostPlot>;

export const PRESET: GhostPlot = {
  id: 'light.hall_lamp',
  periodMin: 60,
  count: 8,
  title: 'The Hallway Haunt',
  story: 'Something in the hallway cannot stop flicking the lamp.',
};

const ASK = `Invent a playful smart-home ghost. Reply as JSON: {"id": one of ${IDS.join(', ')}, "periodMin": 30-120, "count": 4-10, "title": short name, "story": one sentence}. Never pick a lock or the freezer.`;

/** Asks the model for a haunting, then validates it; anything off-script becomes the preset. */
export async function plotGhost(llm: Llm | undefined): Promise<GhostPlot> {
  if (!llm) return PRESET;
  try {
    const message = await llm([{ role: 'user', content: ASK }], undefined, { json: true });
    const plot = GhostPlot.safeParse(JSON.parse(message.content ?? '{}'));
    return plot.success && !plot.data.id.startsWith('lock.') && plot.data.id !== 'plug.bs_freezer' ? plot.data : PRESET;
  } catch {
    return PRESET;
  }
}

export const toPlot = ({ id, periodMin, count }: GhostPlot): PhantomPlot => ({ id, periodMin, count, jitterMin: 2 });

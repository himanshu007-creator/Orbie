import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import express, { Router } from 'express';
import * as z from 'zod/v4';
import { DEMO_CONFIG, HomeConfig, type Engine, type HomeDraft, type HomeLike } from '@receipts/core';

/** Reads the saved home; a missing or unreadable file means the demo apartment. */
export async function loadHome(file: string): Promise<HomeDraft> {
  try {
    return HomeConfig.parse(JSON.parse(await readFile(file, 'utf8')));
  } catch {
    return DEMO_CONFIG;
  }
}

// Written to a temporary file and renamed, so a crash mid-write can never leave half a home behind.
async function saveHome(file: string, config: HomeDraft) {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(config, null, 2) + '\n');
  await rename(tmp, file);
}

/** GET/PUT /api/home. A PUT validates, persists and hot-swaps the home; the ledger is kept. */
export function homeRouter(
  engine: Engine,
  opts: { file: string; initial: HomeDraft; build(config: HomeDraft): HomeLike | Promise<HomeLike> },
) {
  let current = opts.initial;
  const r = Router();
  r.get('/api/home', (_req, res) => void res.json({ config: current }));
  r.put('/api/home', express.json({ limit: '256kb' }), async (req, res) => {
    const parsed = HomeConfig.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: z.prettifyError(parsed.error) });
    await saveHome(opts.file, parsed.data);
    current = parsed.data;
    engine.setHome(await opts.build(parsed.data));
    res.sendStatus(204);
  });
  return r;
}

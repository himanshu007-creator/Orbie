import type { Receipt } from './schemas.ts';

export interface Storage {
  load(): Promise<Receipt[]>;
  append(r: Receipt): Promise<void>;
}

export const memoryStorage = (): Storage => {
  const rows: Receipt[] = [];
  return {
    load: async () => [...rows],
    append: async (r) => {
      rows.push(r);
    },
  };
};

// Dynamic import keeps node:fs out of browser bundles, which only ever use memoryStorage.
export const jsonlStorage = (path: string): Storage => ({
  async load() {
    const { readFile } = await import('node:fs/promises');
    const text = await readFile(path, 'utf8').catch((e: NodeJS.ErrnoException) =>
      e.code === 'ENOENT' ? '' : Promise.reject(e),
    );
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Receipt);
  },
  async append(r) {
    const { appendFile, mkdir } = await import('node:fs/promises');
    const { dirname } = await import('node:path');
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, JSON.stringify(r) + '\n');
  },
});

import type * as FsPromises from 'node:fs/promises';
import type * as Path from 'node:path';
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

// Imported through variables so bundlers never try to resolve node:fs for the browser, which only uses memoryStorage.
const FS = 'node:fs/promises';
const PATH = 'node:path';
const fsp = () => import(FS) as Promise<typeof FsPromises>;
const pathMod = () => import(PATH) as Promise<typeof Path>;

export const jsonlStorage = (file: string): Storage => ({
  async load() {
    const { readFile } = await fsp();
    const text = await readFile(file, 'utf8').catch((e: NodeJS.ErrnoException) =>
      e.code === 'ENOENT' ? '' : Promise.reject(e),
    );
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Receipt);
  },
  async append(r) {
    const { appendFile, mkdir } = await fsp();
    await mkdir((await pathMod()).dirname(file), { recursive: true });
    await appendFile(file, JSON.stringify(r) + '\n');
  },
});

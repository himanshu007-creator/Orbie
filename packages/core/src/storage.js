export const memoryStorage = () => {
  const rows = [];
  return {
    load: async () => [...rows],
    append: async (r) => {
      rows.push(r);
    },
  };
};
// Dynamic import keeps node:fs out of browser bundles, which only ever use memoryStorage.
export const jsonlStorage = (path) => ({
  async load() {
    const { readFile } = await import('node:fs/promises');
    const text = await readFile(path, 'utf8').catch((e) => (e.code === 'ENOENT' ? '' : Promise.reject(e)));
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  },
  async append(r) {
    const { appendFile, mkdir } = await import('node:fs/promises');
    const { dirname } = await import('node:path');
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, JSON.stringify(r) + '\n');
  },
});

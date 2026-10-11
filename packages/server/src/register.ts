import { readFile } from 'node:fs/promises';
import type { McpServer } from '@modelcontextprotocol/server';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { TOOLS, VIEWS, type Engine } from '@receipts/core';

const viewFile = (v: string) => new URL(`../dist/views/${v}/view.html`, import.meta.url);

export function registerAll(server: McpServer, engine: Engine) {
  for (const t of TOOLS) {
    const config = {
      description: t.description,
      inputSchema: t.input,
      outputSchema: t.output,
      annotations: { readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: t.readOnly },
    };
    const run = async (args: unknown) => {
      const o = await t.run(engine, args as never);
      return { content: [{ type: 'text' as const, text: o.speakable }], structuredContent: o };
    };
    if ('view' in t)
      registerAppTool(server, t.name, { ...config, _meta: { ui: { resourceUri: `ui://receipts/${t.view}` } } }, run);
    else server.registerTool(t.name, config, run);
  }
  for (const v of VIEWS) {
    const uri = `ui://receipts/${v}`;
    registerAppResource(server, uri, uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: await readFile(viewFile(v), 'utf8') }],
    }));
  }
  return server;
}

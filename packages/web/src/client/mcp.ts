import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { ToolClient } from '@receipts/core';

export const mcpClient = async (url: string): Promise<ToolClient> => {
  const c = new Client({ name: 'simshow', version: '1.0.0' }); // default connect = initialize handshake
  await c.connect(new StreamableHTTPClientTransport(new URL(url, location.href)));
  return {
    call: async (name, args) => {
      const r = await c.callTool({ name, arguments: args });
      if (r.isError) throw new Error(r.content.map((x) => ('text' in x ? x.text : '')).join(' '));
      return r.structuredContent as never;
    },
  };
};

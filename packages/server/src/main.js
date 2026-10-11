import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpExpressApp } from '@modelcontextprotocol/express';
import * as z from 'zod/v4';
const handler = createMcpHandler(() => {
  const s = new McpServer({ name: 'receipts', version: '1.0.0' });
  s.registerTool('get-time', { description: 'time', inputSchema: z.object({}) }, async () => ({
    content: [{ type: 'text', text: new Date().toISOString() }],
  }));
  return s;
});
const app = createMcpExpressApp();
const node = toNodeHandler(handler);
app.all('/mcp', (req, res) => void node(req, res, req.body));
app.listen(3001);

import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { DEMO_TOKEN, createMockHub } from '@receipts/core';

// A stand-in Home Assistant for trying the real connection path on a laptop: same REST and WebSocket protocol,
// the demo apartment's entities, a known token. Every few seconds it plays a thing a real house does by itself.
const port = Number(process.env.MOCK_HA_PORT ?? 8123);
const hub = createMockHub();

const http = createServer((req, res) => {
  let raw = '';
  req.on('data', (c: Buffer) => (raw += c));
  req.on('end', () => {
    const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v)]));
    const out = hub.rest(
      req.method ?? 'GET',
      new URL(req.url ?? '/', 'http://x').pathname,
      headers,
      raw ? JSON.parse(raw) : undefined,
    );
    const text = 'text' in out && out.text;
    res.writeHead(out.status, { 'content-type': text ? 'text/plain' : 'application/json' });
    res.end(text ? String(out.body) : JSON.stringify(out.body));
  });
});
new WebSocketServer({ server: http, path: '/api/websocket' }).on('connection', (ws) => {
  const conn = hub.attach({ send: (d) => ws.send(d) });
  ws.on('message', (m) => conn.receive(String(m)));
  ws.on('close', () => conn.close());
});

const HAPPENINGS: [string, string, 'manual' | 'automation' | 'unknown'][] = [
  ['light.hallway_lamp', 'off', 'automation'],
  ['light.hallway_lamp', 'on', 'automation'],
  ['light.bedside_lamp', 'off', 'manual'],
  ['light.bedside_lamp', 'on', 'manual'],
];
let i = 0;
if (process.env.MOCK_HA_IDLE !== '1')
  setInterval(() => hub.simulate(...HAPPENINGS[i++ % HAPPENINGS.length]!), 20_000).unref();

http.listen(port, '127.0.0.1', () =>
  console.log(`mock Home Assistant on http://127.0.0.1:${port}  token: ${DEMO_TOKEN}`),
);

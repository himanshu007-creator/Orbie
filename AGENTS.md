# AGENTS.md

Orbie: an MCP server that adds receipts, scope fences, undo and a grounded "why" to a smart home (simulated or Home Assistant).

- `packages/core`: pure TypeScript engine. One schema file (`schemas.ts`), one copy file (`copy.ts`), one tool registry (`tools.ts`), one chaos file (`chaos.ts`). No Node or DOM APIs except behind `jsonlStorage`.
- `packages/server`: Express + `createMcpHandler`. Tool registration loop in `src/register.ts`. AI provider in `src/ai`, Home Assistant in `src/ha.ts`.
- `packages/web`: the app (Vite, React 19, 3D) and the four MCP App views (`src/views`, single-file builds).
- `packages/bench`: Phantom Bench, deterministic.

Commands: `npm run demo`, `npm run dev`, `npm run build`, `npm test`, `npm run e2e`, `npm run bench`, `npm run lint`, `npm run mock-ha`, `npm run sfx`, `npm run screenshots`.
Rules: TypeScript strict; zod imported from `zod/v4`; comments explain why only; no dead code; conventional commits. Secrets live only in git-ignored `.env` files.

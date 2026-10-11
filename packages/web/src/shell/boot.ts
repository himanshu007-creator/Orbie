import { createBus, gameMiddleware } from '../game/events.ts';

// The engine, zod, the MCP client and the 3D scene arrive as later chunks so the landing page paints inside the
// 100 KB first-load budget.
export async function boot() {
  const [{ createSession }, { Shell }, { ready }] = await Promise.all([
    import('../client/session.ts'),
    import('./Shell.tsx'),
    import('../client/idb.ts'),
  ]);
  await ready();
  const bus = createBus();
  const session = await createSession((c) => gameMiddleware(c, bus));
  return { Shell, session, bus };
}

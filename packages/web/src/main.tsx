import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import { createBus, gameMiddleware } from './game/events.ts';
import { Shell } from './shell/Shell.tsx';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/app.css';
import './styles/hud.css';

// The engine, zod and the MCP client load as a second chunk so the shell paints inside the 100 KB first-load budget.
const { createSession } = await import('./client/session.ts');
const bus = createBus();
createRoot(document.getElementById('root')!).render(
  <Shell session={await createSession((c) => gameMiddleware(c, bus))} bus={bus} />,
);

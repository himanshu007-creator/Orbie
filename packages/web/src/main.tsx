import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { createBus, gameMiddleware } from './game/events.ts';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/app.css';

// The engine, zod and the MCP client load as a second chunk so the shell paints inside the 100 KB first-load budget.
const { createSession } = await import('./client/session.ts');
const bus = createBus();
createRoot(document.getElementById('root')!).render(
  <App session={await createSession((c) => gameMiddleware(c, bus))} bus={bus} />,
);

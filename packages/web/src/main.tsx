import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { createSession } from './client/session.ts';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<App session={await createSession()} />);

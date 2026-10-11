import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import { Root } from './shell/Root.tsx';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/app.css';
import './styles/hud.css';
import './styles/landing.css';

createRoot(document.getElementById('root')!).render(<Root />);

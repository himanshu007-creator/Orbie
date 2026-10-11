import '@fontsource-variable/space-grotesk';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { createRoot } from 'react-dom/client';
import { Root } from './shell/Root.tsx';
import { music, unlock } from './ui/sfx.ts';
import './styles/tokens.css';
import './styles/motion.css';
import './styles/app.css';
import './styles/hud.css';
import './styles/landing.css';
import './styles/setup.css';
import './styles/polish.css';

createRoot(document.getElementById('root')!).render(<Root />);

// Start the score right away; it is audible from the first gesture, which also unlocks the cues.
void music.start();
for (const type of ['pointerdown', 'keydown', 'touchstart'])
  addEventListener(type, unlock, { once: true, capture: true });

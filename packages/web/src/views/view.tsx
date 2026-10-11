import { App } from '@modelcontextprotocol/ext-apps';
import type { ToolClient } from '@receipts/core';
import { createRoot } from 'react-dom/client';
import { createStore, useStore } from '../state/store.ts';
import { ConfirmPanel } from '../ui/Confirm.tsx';
import { GhostsPanel } from '../ui/Ghosts.tsx';
import { ReceiptPanel } from '../ui/Receipt.tsx';
import { TimelinePanel } from '../ui/Timeline.tsx';
import '../styles/tokens.css';
import '../styles/motion.css';
import '../styles/app.css';
import '../styles/views.css';

// __VIEW__ is a build-time constant, so each single-file build keeps only its own panel.
const Panel =
  __VIEW__ === 'receipt'
    ? ReceiptPanel
    : __VIEW__ === 'timeline'
      ? TimelinePanel
      : __VIEW__ === 'ghosts'
        ? GhostsPanel
        : ConfirmPanel;

const store = createStore<{ data?: unknown }>({});
const app = new App({ name: `receipts-${__VIEW__}`, version: '1.0.0' });
const call: ToolClient['call'] = async (name, args) =>
  (await app.callServerTool({ name, arguments: args })).structuredContent as never;
// Must be set before connect(), or the first result can arrive unhandled.
app.ontoolresult = (r) => store.set({ data: r.structuredContent });
void app.connect();

document.documentElement.dataset.calm = String(matchMedia('(prefers-reduced-motion: reduce)').matches);

function View() {
  const data = useStore(store, (s) => s.data);
  if (!data) return <p className="view-note">Waiting for the assistant…</p>;
  // The panels pick their own shape from the data; the host only ever sends this view's tool results.
  return <Panel data={data as never} call={call} set={(next) => store.set({ data: next })} />;
}

createRoot(document.getElementById('root')!).render(<View />);

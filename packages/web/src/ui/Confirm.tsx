import { Check, Hand, TriangleAlert } from 'lucide-react';
import type { ToolOut } from '@receipts/core';
import { nameOf } from './format.ts';
import { HoldToConfirm } from './HoldToConfirm.tsx';
import { ReceiptPanel } from './Receipt.tsx';
import type { PanelProps } from './types.ts';

type Plan = ToolOut<'home_plan'>;

export function ConfirmCard({ plan, onConfirm, onCancel }: { plan: Plan; onConfirm(): void; onCancel?(): void }) {
  const fenced = plan.excluded.filter((x) => x.reason === 'protected');
  return (
    <section className="confirm" aria-label="Plan awaiting confirmation">
      <ul className="hits">
        {plan.hits.map((h) => (
          <li key={h.id}>
            <TriangleAlert size={16} aria-hidden /> {h.why}
          </li>
        ))}
      </ul>
      <ul className="targets">
        {plan.targets.map((t) => (
          <li key={t.id}>
            <Check size={14} aria-hidden /> {t.name} → {t.to}
          </li>
        ))}
        {fenced.map((x) => (
          <li key={x.id} className="fenced">
            <Hand size={14} aria-hidden /> {nameOf(x.id)} fenced
          </li>
        ))}
      </ul>
      <div className="confirm-actions">
        {plan.needs_confirmation ? (
          <HoldToConfirm label="Confirm" onConfirm={onConfirm} />
        ) : (
          <button type="button" className="btn" onClick={onConfirm}>
            Go ahead
          </button>
        )}
        {onCancel && (
          <button type="button" className="btn quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </section>
  );
}

export function ConfirmPanel({ data, call, set }: PanelProps<Plan | ToolOut<'home_act'>>) {
  if ('receipt' in data) return <ReceiptPanel data={data} call={call} set={set} />;
  return (
    <ConfirmCard
      plan={data}
      onConfirm={() => call('home_act', { plan_id: data.plan_id, confirm_token: data.confirm_token }).then(set)}
    />
  );
}

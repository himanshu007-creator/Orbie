import {
  CircleHelp,
  Eye,
  Hand,
  ShieldCheck,
  TriangleAlert,
  Undo2,
  Ban,
  FlaskConical,
  FileQuestion,
  type LucideIcon,
} from 'lucide-react';
import type { StampKind } from './format.ts';

const ICON: Record<StampKind, LucideIcon> = {
  VERIFIED: ShieldCheck,
  PARTIAL: TriangleAlert,
  OBSERVED: Eye,
  UNEXPLAINED: CircleHelp,
  UNDONE: Undo2,
  REFUSED: Ban,
  'NO RECORD': FileQuestion,
  FENCED: Hand,
  'DRY RUN': FlaskConical,
};

// Colour never carries the meaning alone: every stamp has an icon and a word.
export function Stamp({ kind, delay }: { kind: StampKind; delay?: number }) {
  const Icon = ICON[kind];
  return (
    <span
      className="stamp"
      data-kind={kind}
      role="img"
      aria-label={`Stamp: ${kind.toLowerCase()}`}
      style={delay === undefined ? undefined : { animationDelay: `${delay}ms` }}
    >
      <Icon size={16} aria-hidden /> {kind}
    </span>
  );
}

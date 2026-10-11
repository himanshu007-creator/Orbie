import type { Receipt } from './schemas.ts';

export type Tone = 'plain' | 'receipts';
type Names = (id: string) => string;

const list = (xs: string[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : (xs[0] ?? 'nothing');
const time = (r: Receipt) => r.ts.slice(11, 16);
const WHO: Record<Receipt['actor'], string> = {
  voice_agent: 'the voice assistant',
  automation: 'an automation',
  manual: 'a manual switch',
  unknown: 'an unknown source',
};

// Facts are identical across tones; only the phrasing around them differs.
export const copy = (tone: Tone) => {
  const r = tone === 'receipts';
  return {
    acted: (to: string, names: string[], fenced: string[]) =>
      `${r ? 'Receipt printed.' : 'Done.'} Set ${list(names)} to ${to}.${fenced.length ? ` Left alone: ${list(fenced)}.` : ''}`,
    ready: (to: string, names: string[], fenced: string[]) =>
      `Ready to set ${list(names)} to ${to}.${fenced.length ? ` Fenced off: ${list(fenced)}.` : ''}`,
    needsConfirm: (count: number, reasons: string[]) =>
      `${r ? 'Hold up.' : 'Please confirm.'} This touches ${count} device${count === 1 ? '' : 's'} (${reasons.join('; ')}). Say yes to go ahead.`,
    blocked: (reason: string) => `${r ? 'Refused, and receipted.' : 'I did not do that.'} ${reason}.`,
    duplicate: () =>
      r ? 'Already done moments ago. Same receipt, no repeat.' : 'That was just done, so I did not repeat it.',
    fact: (rc: Receipt, nameOf: Names) => {
      const what = rc.changes.map((c) => `${nameOf(c.id)} ${c.from} to ${c.to}`).join(', ') || 'nothing';
      const cause = rc.utterance ? ` after "${rc.utterance}"` : rc.ref ? ` (${rc.ref})` : '';
      return `${time(rc)} UTC · ${WHO[rc.actor]}: ${rc.kind} ${what}${cause} [evidence ${rc.evidence}]`;
    },
    whyAttributed: (facts: string[]) => `Here is what the record shows: ${facts.join(' ')}`,
    whyPartial: (facts: string[]) => `The record is incomplete, so treat this as partial: ${facts.join(' ')}`,
    whyUnknown: () => "I can't tell who did that, and I won't guess.",
    whyNoActivity: (name: string, earlier?: string) =>
      `Nothing was recorded for ${name} around then, so I can't say why, and I won't guess.${earlier ? ` The last thing on record for it: ${earlier}` : ' There are no earlier receipts for it either.'}`,
    whyPremise: (name: string, claimed: string, actual: string) =>
      `I have no record of ${name} turning ${claimed}; the record shows it was turned ${actual}.`,
    undone: (names: string[]) => `${r ? 'Undone and receipted.' : 'Undone.'} Restored ${list(names)}.`,
    undoConflict: (names: string[]) =>
      `I left everything as is: ${list(names)} changed since, so undoing would overwrite newer changes.`,
    nothingToUndo: () => 'There is no action to undo.',
    found: (names: string[]) => (names.length ? `I can see ${list(names)}.` : 'No device matches that.'),
    timeline: (count: number, chainOk: boolean) =>
      `${count} receipt${count === 1 ? '' : 's'} in that window. ${chainOk ? 'The chain checks out.' : 'The chain is broken.'}`,
    ghosts: (found: { name: string; count: number; periodMin?: number }[]) =>
      found.length
        ? `${r ? 'Ghost Hunt:' : 'Found unexplained changes:'} ${list(
            found.map(
              (g) =>
                `${g.name} changed ${g.count} times with no known cause${g.periodMin ? `, about every ${g.periodMin} minutes` : ''}`,
            ),
          )}.`
        : 'No unexplained changes.',
  };
};

const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : (xs[0] ?? 'nothing'));
const time = (r) => r.ts.slice(11, 16);
const WHO = {
  voice_agent: 'the voice assistant',
  automation: 'an automation',
  manual: 'a manual switch',
  unknown: 'an unknown source',
};
// Facts are identical across tones; only the phrasing around them differs.
export const copy = (tone) => {
  const r = tone === 'receipts';
  return {
    acted: (to, names, fenced) =>
      `${r ? 'Receipt printed.' : 'Done.'} Set ${list(names)} to ${to}.${fenced.length ? ` Left alone: ${list(fenced)}.` : ''}`,
    ready: (to, names, fenced) =>
      `Ready to set ${list(names)} to ${to}.${fenced.length ? ` Fenced off: ${list(fenced)}.` : ''}`,
    needsConfirm: (count, reasons) =>
      `${r ? 'Hold up.' : 'Please confirm.'} This touches ${count} device${count === 1 ? '' : 's'} (${reasons.join('; ')}). Say yes to go ahead.`,
    blocked: (reason) => `${r ? 'Refused, and receipted.' : 'I did not do that.'} ${reason}.`,
    duplicate: () =>
      r ? 'Already done moments ago. Same receipt, no repeat.' : 'That was just done, so I did not repeat it.',
    fact: (rc, nameOf) => {
      const what = rc.changes.map((c) => `${nameOf(c.id)} ${c.from} to ${c.to}`).join(', ') || 'nothing';
      const cause = rc.utterance ? ` after "${rc.utterance}"` : rc.ref ? ` (${rc.ref})` : '';
      return `${time(rc)} UTC · ${WHO[rc.actor]}: ${rc.kind} ${what}${cause} [evidence ${rc.evidence}]`;
    },
    whyAttributed: (facts) => `Here is what the record shows: ${facts.join(' ')}`,
    whyPartial: (facts) => `The record is incomplete, so treat this as partial: ${facts.join(' ')}`,
    whyUnknown: () => "I can't tell who did that, and I won't guess.",
    whyNoActivity: (name) => `Nothing was recorded for ${name} around then.`,
    undone: (names) => `${r ? 'Undone and receipted.' : 'Undone.'} Restored ${list(names)}.`,
    undoConflict: (names) =>
      `I left everything as is: ${list(names)} changed since, so undoing would overwrite newer changes.`,
    nothingToUndo: () => 'There is no action to undo.',
    ghosts: (found) =>
      found.length
        ? `${r ? 'Ghost Hunt:' : 'Found unexplained changes:'} ${list(found.map((g) => `${g.name} changed ${g.count} times with no known cause${g.periodMin ? `, about every ${g.periodMin} minutes` : ''}`))}.`
        : 'No unexplained changes.',
  };
};

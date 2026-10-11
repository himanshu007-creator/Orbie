import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEVICES } from './home.ts';
import { resolve } from './resolver.ts';

const ids = (text: string, room?: string) => resolve(DEVICES, text, room).targets.map((d) => d.id);

describe('resolver', () => {
  it('never returns a plug or protected device for a group request', () => {
    const prefix = fc.constantFrom('', 'turn off', 'switch', 'please', 'all', 'the');
    const group = fc.constantFrom('lights', 'light', 'lamps', 'lamp');
    const room = fc.constantFrom('', 'bedroom', 'living', 'kitchen', 'basement', 'hallway');
    fc.assert(
      fc.property(prefix, group, room, fc.constantFrom(undefined, 'bedroom', 'basement'), (p, g, r, origin) => {
        const { targets } = resolve(DEVICES, `${p} ${r} ${g} off`, origin);
        expect(targets.every((d) => d.kind === 'light' && !d.protected)).toBe(true);
      }),
    );
  });

  it('fences the grow plug and out-of-room lights', () => {
    const { targets, excluded } = resolve(DEVICES, 'lights off', 'bedroom');
    expect(targets.map((d) => d.id)).toEqual(['light.br_ceiling', 'light.br_bedside']);
    expect(excluded).toContainEqual({ id: 'plug.bs_grow', reason: 'protected' });
    expect(excluded).toContainEqual({ id: 'light.hall_lamp', reason: 'out_of_room' });
  });

  it('returns the grow plug when it is named', () => {
    expect(ids('turn off the grow lights')).toEqual(['plug.bs_grow']);
  });

  it('is deterministic and keeps locks out of everything', () => {
    expect(ids('everything off')).toEqual(ids('everything off'));
    expect(ids('everything off')).not.toContain('lock.front');
    expect(ids('everything off')).not.toContain('plug.bs_freezer');
  });
});

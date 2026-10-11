import type { Device, Excluded } from './schemas.ts';
export declare function resolve(
  devices: Device[],
  text: string,
  room?: string,
): {
  targets: {
    id: string;
    name: string;
    kind: 'light' | 'plug' | 'lock' | 'climate';
    room: string;
    aliases?: string[] | undefined;
    protected?: boolean | undefined;
    caps?: string[] | undefined;
    initial?: 'on' | 'off' | 'locked' | 'unlocked' | undefined;
  }[];
  excluded: Excluded[];
};

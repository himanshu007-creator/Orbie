import type { Clock } from './clock.ts';
import type { Home } from './home.ts';
export declare const rng: (seed: number) => () => number;
export declare function hourlyPhantom(home: Home, clock: Clock, id: string, random?: () => number): void;
export declare const automation: (home: Home, id: string, ref: string) => 'on' | 'off' | 'locked' | 'unlocked';
export declare const manual: (home: Home, id: string) => 'on' | 'off' | 'locked' | 'unlocked';

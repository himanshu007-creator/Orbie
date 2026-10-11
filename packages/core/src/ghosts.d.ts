import type { Ghost, Receipt } from './schemas.ts';
export declare const scanGhosts: (items: Receipt[], since: number) => Ghost[];

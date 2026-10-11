import { useSyncExternalStore } from 'react';

export type RouteName = 'landing' | 'app' | 'setup';
export interface Route {
  name: RouteName;
  /** The share-link fragment when the hash is `#/r/<fragment>`; it opens over the app. */
  share?: string;
}

export const parseRoute = (hash: string): Route =>
  hash.startsWith('#/r/')
    ? { name: 'app', share: hash.slice(4) }
    : hash.startsWith('#/app')
      ? { name: 'app' }
      : hash.startsWith('#/setup')
        ? { name: 'setup' }
        : { name: 'landing' };

const subscribe = (cb: () => void) => {
  addEventListener('hashchange', cb);
  return () => removeEventListener('hashchange', cb);
};

/** Hash routes, no router library; the hash string is the snapshot so React only re-renders when it changes. */
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash);
export const go = (to: '#/' | '#/app' | '#/setup') => {
  location.hash = to;
};

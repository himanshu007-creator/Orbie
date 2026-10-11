import { useSyncExternalStore } from 'react';

export interface Store<S> {
  get(): S;
  subscribe(l: () => void): () => void;
  set(p: Partial<S> | ((s: S) => Partial<S>)): void;
}

export const createStore = <S>(init: S): Store<S> => {
  let s = init;
  const ls = new Set<() => void>();
  return {
    get: () => s,
    subscribe: (l) => (ls.add(l), () => ls.delete(l)),
    set: (p) => {
      s = { ...s, ...(typeof p === 'function' ? p(s) : p) };
      ls.forEach((l) => l());
    },
  };
};

// Selectors must return existing references or primitives, otherwise useSyncExternalStore re-renders forever.
export const useStore = <S, T>(st: Store<S>, pick: (s: S) => T) =>
  useSyncExternalStore(st.subscribe, () => pick(st.get()));

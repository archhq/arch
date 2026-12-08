export type ExternalStore<S, A> = {
  getState(): S;
  subscribe(listener: () => void): () => void;
  dispatch(action: A): void;
};

export const createExternalStore = <S, A>(
  initial: S,
  reduce: (state: S, action: A) => S,
): ExternalStore<S, A> => {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatch: (action) => {
      state = reduce(state, action);
      for (const listener of listeners) listener();
    },
  };
};

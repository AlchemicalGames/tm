// A minimal state store: one value, replaced (never mutated in place), with change listeners.

export function createStore(initialState) {
  let state = initialState;
  const subscribers = new Set();

  const get = () => state;

  /** Replace the state. `change` is the new state or a function (oldState) => newState. */
  function set(change) {
    const next = typeof change === 'function' ? change(state) : change;
    if (Object.is(next, state)) return state;
    const previous = state;
    state = next;
    for (const subscriber of [...subscribers]) subscriber(state, previous);
    return state;
  }

  /** Shallow-merge an object of changes into an object state. */
  const patch = (changes) => set((old) => ({ ...old, ...changes }));

  function subscribe(subscriber) {
    subscribers.add(subscriber);
    return () => subscribers.delete(subscriber);
  }

  /** Listen to one derived value; the listener runs only when that value changes. */
  function select(selector, listener) {
    let selected = selector(state);
    return subscribe((next) => {
      const value = selector(next);
      if (Object.is(value, selected)) return;
      const before = selected;
      selected = value;
      listener(value, before);
    });
  }

  return { get, set, patch, subscribe, select };
}

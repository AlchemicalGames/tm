// A small event emitter. Features talk to each other through events instead of patching functions.

export function createEmitter() {
  const listeners = new Map();

  function on(eventName, listener) {
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(listener);
    return () => off(eventName, listener);
  }

  function once(eventName, listener) {
    const stop = on(eventName, (payload) => {
      stop();
      listener(payload);
    });
    return stop;
  }

  function off(eventName, listener) {
    const set = listeners.get(eventName);
    if (!set) return;
    set.delete(listener);
    if (!set.size) listeners.delete(eventName);
  }

  /** Call every listener. One failing listener never stops the others; failures are returned. */
  function emit(eventName, payload) {
    const failures = [];
    for (const listener of [...(listeners.get(eventName) || [])]) {
      try {
        listener(payload);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length && eventName !== 'error') emit('error', { eventName, failures });
    return failures;
  }

  const listenerCount = (eventName) => (listeners.get(eventName) || new Set()).size;

  return { on, once, off, emit, listenerCount };
}

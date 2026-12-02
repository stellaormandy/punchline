import { beforeEach } from 'vitest';

// Node 26 + jsdom leaves `localStorage` undefined, so install an in-memory stub.
// Only applies in DOM environments; pure-logic tests run under node untouched.
function createStorage(): Storage {
  let store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => {
      store = new Map();
    },
    getItem: (key) => (store.has(key) ? (store.get(key) as string) : null),
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(String(key), String(value));
    },
  };
}

if (typeof window !== 'undefined') {
  const storage = createStorage();
  for (const target of [window, globalThis]) {
    Object.defineProperty(target, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
  }
  beforeEach(() => {
    storage.clear();
  });
}

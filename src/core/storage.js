// Bigger browser data (autosaved maps, sessions, pictures), kept in IndexedDB.
//
// The database is named "tm1" so it stays apart from the v63 app on the same web address.
// Every failure is reported through `onError`, so a save can never fail without the user being told.

export const DATABASE_NAME = 'tm1';
export const DATABASE_VERSION = 1;
export const STORES = ['maps', 'games', 'pictures', 'state'];

function requestAsPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Storage request failed'));
  });
}

function openDatabase(indexedDB, name) {
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(name, DATABASE_VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const store of STORES) {
        if (!database.objectStoreNames.contains(store)) database.createObjectStore(store);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('The storage database could not be opened'));
    request.onblocked = () => reject(new Error('The storage database is in use by an older page'));
  });
}

/** Keeps data only while the page is open. Used when the browser has no usable IndexedDB. */
function memoryStores() {
  const stores = new Map(STORES.map((store) => [store, new Map()]));
  return {
    get: async (store, key) => structuredClone(stores.get(store).get(key)),
    put: async (store, key, value) => void stores.get(store).set(key, structuredClone(value)),
    remove: async (store, key) => void stores.get(store).delete(key),
    keys: async (store) => [...stores.get(store).keys()].sort(),
    clear: async (store) => void stores.get(store).clear(),
    close() {},
  };
}

function databaseStores(database) {
  function run(store, mode, action) {
    return new Promise((resolve, reject) => {
      let result;
      const transaction = database.transaction(store, mode);
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error('Storage transaction failed'));
      transaction.onabort = () => reject(transaction.error || new Error('Storage transaction was cancelled'));
      requestAsPromise(action(transaction.objectStore(store))).then((value) => {
        result = value;
      }, reject);
    });
  }
  return {
    get: (store, key) => run(store, 'readonly', (objects) => objects.get(key)),
    put: (store, key, value) => run(store, 'readwrite', (objects) => objects.put(value, key)).then(() => undefined),
    remove: (store, key) => run(store, 'readwrite', (objects) => objects.delete(key)).then(() => undefined),
    keys: (store) => run(store, 'readonly', (objects) => objects.getAllKeys()),
    clear: (store) => run(store, 'readwrite', (objects) => objects.clear()).then(() => undefined),
    close: () => database.close(),
  };
}

/**
 * Open the app's storage. Always resolves: if IndexedDB cannot be used, the result has
 * `persistent: false`, keeps data in memory only, and `onError` has been told why.
 *
 * `onError({ operation, store, key, error })` is called for every failed operation, and the
 * operation's promise is rejected as well.
 */
export async function openStorage({ indexedDB = globalThis.indexedDB, name = DATABASE_NAME, onError = () => {} } = {}) {
  let backend;
  let persistent = true;
  try {
    if (!indexedDB) throw new Error('This browser has no IndexedDB');
    backend = databaseStores(await openDatabase(indexedDB, name));
  } catch (error) {
    persistent = false;
    backend = memoryStores();
    onError({ operation: 'open', store: '', key: '', error });
  }

  function guarded(operation) {
    return async (store, key, value) => {
      try {
        if (!STORES.includes(store)) throw new Error(`Unknown store "${store}"`);
        return await backend[operation](store, key, value);
      } catch (error) {
        onError({ operation, store, key: key ?? '', error });
        throw error;
      }
    };
  }

  return {
    persistent,
    get: guarded('get'),
    put: guarded('put'),
    remove: guarded('remove'),
    keys: guarded('keys'),
    clear: guarded('clear'),
    close: () => backend.close(),
  };
}

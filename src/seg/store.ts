// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What is kept in the app's IndexedDB: the sky model once downloaded, and the
// person's sky library (library/library.ts). Each photo's mask is kept with
// the photo, in the project (mask.ts).

export interface ModelStore {
  /** Whether bytes are kept under `sha256`, without reading them. */
  hasModel(sha256: string): Promise<boolean>;
  getModel(sha256: string): Promise<ArrayBuffer | null>;
  putModel(sha256: string, bytes: ArrayBuffer): Promise<void>;
  deleteModel(sha256: string): Promise<void>;
}

/** A key-value object store, as the library keeps its records. */
export interface KeyValueStore<T> {
  get(key: string): Promise<T | null>;
  put(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  all(): Promise<T[]>;
}

const DB = "sky-replacement";
export const MODELS = "models";
export const SKIES = "skies";

export function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB request failed"));
  });
}

let opened: Promise<IDBDatabase> | null = null;

/** The extension's database, opened on first use. */
function database(factory: IDBFactory): Promise<IDBDatabase> {
  return (opened ??= new Promise((resolve, reject) => {
    const r = factory.open(DB, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(MODELS);
      r.result.createObjectStore(SKIES);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => {
      opened = null;
      reject(r.error ?? new Error("IndexedDB wouldn't open"));
    };
  }));
}

/** An object store of the extension's database as a KeyValueStore. */
export function indexedDbStore<T>(name: string, factory: IDBFactory = indexedDB): KeyValueStore<T> {
  const store = async (mode: IDBTransactionMode) => (await database(factory)).transaction(name, mode).objectStore(name);
  return {
    get: async (key) => ((await request((await store("readonly")).get(key))) as T | undefined) ?? null,
    put: async (key, value) => void (await request((await store("readwrite")).put(value, key))),
    delete: async (key) => void (await request((await store("readwrite")).delete(key))),
    all: async () => (await request((await store("readonly")).getAll())) as T[],
  };
}

/** Records in memory, for a window without IndexedDB and for tests. */
export function memoryStore<T>(): KeyValueStore<T> {
  const items = new Map<string, T>();
  return {
    get: async (key) => items.get(key) ?? null,
    put: async (key, value) => void items.set(key, value),
    delete: async (key) => void items.delete(key),
    all: async () => [...items.values()],
  };
}

export function modelStore(kv: KeyValueStore<ArrayBuffer>): ModelStore {
  return {
    hasModel: async (sha) => (await kv.get(sha)) !== null,
    getModel: async (sha) => {
      const v = await kv.get(sha);
      return v instanceof ArrayBuffer ? v : null;
    },
    putModel: (sha, bytes) => kv.put(sha, bytes),
    deleteModel: (sha) => kv.delete(sha),
  };
}

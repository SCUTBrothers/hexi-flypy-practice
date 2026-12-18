import { isHanCharacter } from "./explain";
import type { ImportedRimeDict, RimeCodeEntry, RimeDictMeta } from "./types";

export const MAX_DICT_BYTES = 20 * 1024 * 1024;
const DB_NAME = "hexi-shape-dict-v1";
const DB_VERSION = 1;
const STORE_META = "meta";
const STORE_ENTRIES = "entries";
const PACKED_ENTRIES_KEY = "__all__";

type ParsedRimeResult = {
  readonly entries: Map<string, RimeCodeEntry[]>;
  readonly charCount: number;
  readonly entryCount: number;
  readonly skippedSingleShape: number;
  readonly format: "tilde" | "four-code" | "mixed";
};

export function parseRimeDictionary(text: string): ParsedRimeResult {
  const entries = new Map<string, RimeCodeEntry[]>();
  let tildeCount = 0;
  let fourCount = 0;
  let entryCount = 0;
  let skippedSingleShape = 0;

  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const parts = line.split("\t");
    if (parts.length < 2) continue;
    const character = parts[0].trim();
    const rawCode = parts[1].trim();
    const weight = parts[2] ? Number.parseFloat(parts[2]) || 0 : 0;
    if (!character || !rawCode || !isHanCharacter(character)) continue;

    let sound: string;
    let shape: string;
    const tildeMatch = /^([a-z]{2})~([a-z]{2})$/.exec(rawCode);
    if (tildeMatch) {
      sound = tildeMatch[1];
      shape = tildeMatch[2];
      tildeCount++;
    } else if (/^[a-z]{2}~[a-z]$/.test(rawCode)) {
      skippedSingleShape++;
      continue;
    } else {
      const fourMatch = /^([a-z]{2})([a-z]{2})$/.exec(rawCode);
      if (!fourMatch) continue;
      sound = fourMatch[1];
      shape = fourMatch[2];
      fourCount++;
    }

    const existing = entries.get(character) ?? [];
    if (!existing.some((item) => item.sound === sound && item.shape === shape)) {
      existing.push({ sound, shape, weight });
      entryCount++;
    }
    entries.set(character, existing);
  }

  for (const list of entries.values()) {
    list.sort((a, b) => b.weight - a.weight);
  }

  const format: ParsedRimeResult["format"] =
    tildeCount > 0 && fourCount > 0 ? "mixed" : tildeCount > 0 ? "tilde" : "four-code";

  return {
    entries,
    charCount: entries.size,
    entryCount,
    skippedSingleShape,
    format,
  };
}

function openDictDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) db.createObjectStore(STORE_ENTRIES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
    req.onblocked = () => reject(new Error("indexedDB open blocked"));
  });
}

function waitTransaction(tx: IDBTransaction, fallbackMessage: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(fallbackMessage));
    tx.onabort = () => reject(tx.error ?? new Error(`${fallbackMessage} (aborted)`));
  });
}

function isPackedEntryArray(value: unknown): value is [string, RimeCodeEntry[]][] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        Array.isArray(item) &&
        item.length === 2 &&
        typeof item[0] === "string" &&
        Array.isArray(item[1]),
    )
  );
}

export async function saveImportedRimeDict(
  fileName: string,
  parsed: ParsedRimeResult,
): Promise<ImportedRimeDict> {
  const baseMeta = {
    fileName,
    importedAt: new Date().toISOString().slice(0, 10),
    charCount: parsed.charCount,
    entryCount: parsed.entryCount,
    format: parsed.format,
  };

  let db: IDBDatabase | null = null;
  try {
    db = await openDictDb();
    const meta: RimeDictMeta = { ...baseMeta, storage: "indexeddb" };
    const tx = db.transaction([STORE_META, STORE_ENTRIES], "readwrite");
    const done = waitTransaction(tx, "indexedDB write failed");
    const metaStore = tx.objectStore(STORE_META);
    const entryStore = tx.objectStore(STORE_ENTRIES);
    metaStore.clear();
    entryStore.clear();
    metaStore.put(meta, "active");
    entryStore.put(Array.from(parsed.entries.entries()), PACKED_ENTRIES_KEY);
    await done;
    return { meta, entries: parsed.entries };
  } catch {
    return {
      meta: { ...baseMeta, storage: "memory" },
      entries: parsed.entries,
    };
  } finally {
    db?.close();
  }
}

export async function loadImportedRimeDict(): Promise<ImportedRimeDict | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDictDb();
    const meta = await new Promise<RimeDictMeta | undefined>((resolve, reject) => {
      const tx = db!.transaction(STORE_META, "readonly");
      tx.onabort = () => reject(tx.error ?? new Error("indexedDB read aborted"));
      const req = tx.objectStore(STORE_META).get("active");
      req.onsuccess = () => resolve(req.result as RimeDictMeta | undefined);
      req.onerror = () => reject(req.error ?? new Error("indexedDB meta read failed"));
    });
    if (!meta || typeof meta.fileName !== "string") {
      return null;
    }

    const packed = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(STORE_ENTRIES, "readonly");
      tx.onabort = () => reject(tx.error ?? new Error("indexedDB read aborted"));
      const req = tx.objectStore(STORE_ENTRIES).get(PACKED_ENTRIES_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("indexedDB entries read failed"));
    });
    if (isPackedEntryArray(packed)) {
      return { meta, entries: new Map(packed) };
    }

    // Backwards-compatible cursor fallback for legacy per-character entries.
    const entries = await new Promise<Map<string, RimeCodeEntry[]>>((resolve, reject) => {
      const result = new Map<string, RimeCodeEntry[]>();
      const tx = db!.transaction(STORE_ENTRIES, "readonly");
      tx.onabort = () => reject(tx.error ?? new Error("indexedDB cursor aborted"));
      const req = tx.objectStore(STORE_ENTRIES).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(result);
          return;
        }
        if (
          typeof cursor.key === "string" &&
          cursor.key !== PACKED_ENTRIES_KEY &&
          Array.isArray(cursor.value)
        ) {
          result.set(cursor.key, cursor.value as RimeCodeEntry[]);
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error ?? new Error("indexedDB cursor failed"));
    });
    return { meta, entries };
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearImportedRimeDict(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDictDb();
    const tx = db.transaction([STORE_META, STORE_ENTRIES], "readwrite");
    const done = waitTransaction(tx, "indexedDB clear failed");
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_ENTRIES).clear();
    await done;
  } catch {
    // Ignore when IndexedDB is unavailable.
  } finally {
    db?.close();
  }
}

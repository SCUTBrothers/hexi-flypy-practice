import { describe, expect, test, vi } from "vite-plus/test";
import { parseRimeDictionary, saveImportedRimeDict } from "../rime-dict";

describe("browser Rime dictionary parser", () => {
  test("parses tilde and four-code formats, skips 1-letter shortcodes, sorts, deduplicates, and handles surrogate pairs", () => {
    const sample = [
      "# comment line",
      "---",
      "name: flypy_chars",
      "...",
      "爱\tai~vy\t20",
      "爱\tai~py\t500",
      "爱\tai~py\t10",
      "的\tde~b\t800",
      "鹤\thedn\t300",
      "𠮷\tji~tk\t15",
      "双字词\tux~ab\t999",
      "坏行\tinvalid\t1",
    ].join("\n");

    const result = parseRimeDictionary(sample);
    expect(result.charCount).toBe(3);
    expect(result.entryCount).toBe(4);
    expect(result.skippedSingleShape).toBe(1);
    expect(result.format).toBe("mixed");

    expect(result.entries.get("爱")).toEqual([
      { sound: "ai", shape: "py", weight: 500 },
      { sound: "ai", shape: "vy", weight: 20 },
    ]);
    expect(result.entries.has("的")).toBe(false);
    expect(result.entries.get("鹤")).toEqual([{ sound: "he", shape: "dn", weight: 300 }]);
    expect(result.entries.get("𠮷")).toEqual([{ sound: "ji", shape: "tk", weight: 15 }]);
    expect(result.entries.has("双字词")).toBe(false);
  });

  test("falls back to memory storage and closes db when IndexedDB transaction aborts", async () => {
    const closeSpy = vi.fn();
    const fakeStore = { clear: vi.fn(), put: vi.fn() };
    const fakeTx = {
      objectStore: () => fakeStore,
      oncomplete: null as (() => void) | null,
      onerror: null as (() => void) | null,
      onabort: null as (() => void) | null,
      error: new DOMException("QuotaExceededError", "QuotaExceededError"),
    };
    const fakeDb = {
      objectStoreNames: { contains: () => true },
      transaction: () => {
        queueMicrotask(() => fakeTx.onabort?.());
        return fakeTx;
      },
      close: closeSpy,
    };
    const fakeIdb = {
      open: () => {
        const req = {
          result: fakeDb,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onupgradeneeded: null as (() => void) | null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    vi.stubGlobal("indexedDB", fakeIdb);
    try {
      const parsed = parseRimeDictionary("鹤\thedn\t100");
      const saved = await saveImportedRimeDict("quota.dict.yaml", parsed);
      expect(saved.meta.storage).toBe("memory");
      expect(saved.meta.charCount).toBe(1);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

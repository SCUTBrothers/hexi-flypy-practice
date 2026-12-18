import { describe, expect, test } from "vite-plus/test";
import { STORAGE } from "../../practice";
import { SHAPE_BANK_BY_CHAR } from "../data/bank";
import { makeCharItem, makeComboItem, makeComboItems, makeRootItem } from "../data/courses";
import { SHAPE_ROOT_BY_TOKEN } from "../data/roots";
import {
  adaptiveShapeSequence,
  createShapeSession,
  resolveMistakeItem,
  shapeReducer,
} from "../engine";
import {
  SHAPE_PREFS_KEY,
  SHAPE_PROGRESS_KEY,
  freshShapeProgress,
  loadShapePrefs,
  loadShapeProgress,
  saveShapeProgress,
} from "../storage";
import type { ImportedRimeDict, ShapeSession, ShapeState } from "../types";

function makeSessionState(
  items: ShapeSession["items"],
  page: ShapeSession["page"] = "practice",
): ShapeState {
  return {
    progress: freshShapeProgress(),
    session: {
      items,
      index: 0,
      input: "",
      attempts: 0,
      correct: 0,
      failed: false,
      itemMistakes: 0,
      error: "",
      paused: false,
      done: false,
      revealed: false,
      assisted: 0,
      activeMs: 0,
      lastAction: 0,
      page,
      groupId: "shape-comp-hard",
      mode: items[0].mode,
    },
  };
}

describe("shape practice engine & state machine", () => {
  test("handles 1-key root, 2-key char, and IME non-ASCII safely", () => {
    const rootItem = makeRootItem(SHAPE_ROOT_BY_TOKEN.get("扌")!);
    const charItem = makeCharItem(SHAPE_BANK_BY_CHAR.get("鹤")!);
    let state = makeSessionState([rootItem, charItem]);

    // IME input does not count as mistake or attempt
    state = shapeReducer(state, { type: "input", value: "中文", now: 1000, day: "2026-12-15" });
    expect(state.session?.error).toContain("英文输入法");
    expect(state.progress.attempts).toBe(0);

    // Correct 1-key root advances immediately
    state = shapeReducer(state, { type: "input", value: "f", now: 1200, day: "2026-12-15" });
    expect(state.session?.index).toBe(1);
    expect(state.progress.correct).toBe(1);

    // 2-key char: 1st wrong hit shows clue without auto-reveal, 2nd wrong hit auto-reveals
    state = shapeReducer(state, { type: "input", value: "x", now: 1400, day: "2026-12-15" });
    expect(state.session?.failed).toBe(true);
    expect(state.session?.itemMistakes).toBe(1);
    expect(state.session?.revealed).toBe(false);
    expect(state.progress.mistakes[charItem.id]?.misses).toBe(1);

    state = shapeReducer(state, { type: "input", value: "k", now: 1600, day: "2026-12-15" });
    expect(state.session?.itemMistakes).toBe(2);
    expect(state.session?.revealed).toBe(true);
    expect(state.session?.assisted).toBe(1);

    // Complete 2-key char
    state = shapeReducer(state, { type: "input", value: "d", now: 1800, day: "2026-12-15" });
    expect(state.session?.input).toBe("d");
    state = shapeReducer(state, { type: "input", value: "dn", now: 2000, day: "2026-12-15" });
    expect(state.session?.done).toBe(true);
    expect(state.session?.lastReview?.matchedCode).toBe("dn");
  });

  test("4-key combo mode preserves sound segment on shape mistake and records role stats", () => {
    const comboItem = makeComboItem(SHAPE_BANK_BY_CHAR.get("鹤")!)!;
    let state = makeSessionState([comboItem]);

    state = shapeReducer(state, { type: "input", value: "h", now: 1000, day: "2026-12-15" });
    state = shapeReducer(state, { type: "input", value: "he", now: 1100, day: "2026-12-15" });
    expect(state.session?.input).toBe("he");

    // Wrong 3rd key keeps "he" locked in place
    state = shapeReducer(state, { type: "input", value: "heb", now: 1200, day: "2026-12-15" });
    expect(state.session?.input).toBe("he");
    expect(state.session?.error).toContain("音码正确");
    expect(state.progress.keyStats["combo-shape:d"]?.errors).toBe(1);
    expect(state.progress.keyStats["combo-sound:h"]?.errors).toBe(0);

    // Continue from locked sound segment
    state = shapeReducer(state, { type: "input", value: "hed", now: 1300, day: "2026-12-15" });
    state = shapeReducer(state, { type: "input", value: "hedn", now: 1400, day: "2026-12-15" });
    expect(state.session?.done).toBe(true);
  });

  test("supports local dict multi-shape variant acceptance and marks usedVariant", () => {
    const dict: ImportedRimeDict = {
      meta: {
        fileName: "test.dict.yaml",
        importedAt: "2026-12-15",
        charCount: 1,
        entryCount: 2,
        format: "tilde",
        storage: "memory",
      },
      entries: new Map([
        [
          "爱",
          [
            { sound: "ai", shape: "py", weight: 100 },
            { sound: "ai", shape: "vy", weight: 50 },
          ],
        ],
      ]),
    };

    const item = makeCharItem(SHAPE_BANK_BY_CHAR.get("爱")!, dict, true);
    expect(item.acceptedAnswers).toEqual(["py", "vy"]);

    let state = makeSessionState([item]);
    state = shapeReducer(state, { type: "input", value: "v", now: 1000, day: "2026-12-15" });
    state = shapeReducer(state, { type: "input", value: "vy", now: 1100, day: "2026-12-15" });
    expect(state.session?.done).toBe(true);
    expect(state.session?.lastReview?.usedVariant).toBe(true);
    expect(state.session?.lastReview?.matchedCode).toBe("vy");
  });

  test("lights up course only when independent >= 90% and removes mistakes after 3 clean streaks", () => {
    const item = makeCharItem(SHAPE_BANK_BY_CHAR.get("明")!);
    let state = makeSessionState([item]);

    // Independent 100% lights up course
    state = shapeReducer(state, { type: "input", value: "oo", now: 1000, day: "2026-12-15" });
    expect(state.progress.completed).toContain("shape-comp-hard:char");

    // Miss once then clear with 3 clean streaks
    state = {
      ...state,
      session: { ...state.session!, index: 0, done: false, attempts: 0, correct: 0 },
    };
    state = shapeReducer(state, { type: "input", value: "z", now: 1100, day: "2026-12-15" });
    expect(state.progress.mistakes[item.id]?.streak).toBe(0);
    // Recovering same failed item does not increment streak
    state = shapeReducer(state, { type: "input", value: "oo", now: 1200, day: "2026-12-15" });
    expect(state.progress.mistakes[item.id]?.streak).toBe(0);

    for (let i = 1; i <= 3; i++) {
      state = {
        ...state,
        session: {
          ...state.session!,
          index: 0,
          done: false,
          failed: false,
          revealed: false,
          itemMistakes: 0,
        },
      };
      state = shapeReducer(state, {
        type: "input",
        value: "oo",
        now: 1200 + i * 100,
        day: "2026-12-15",
      });
    }
    expect(state.progress.mistakes[item.id]).toBeUndefined();
  });

  test("resolves orphan custom dict mistakes via snapshot and weights weak keys in adaptiveSequence", () => {
    const dict: ImportedRimeDict = {
      meta: {
        fileName: "custom.dict.yaml",
        importedAt: "2026-12-15",
        charCount: 1,
        entryCount: 1,
        format: "tilde",
        storage: "memory",
      },
      entries: new Map([["𠮷", [{ sound: "ji", shape: "tk", weight: 10 }]]]),
    };

    const customSession = createShapeSession({
      page: "random",
      progress: freshShapeProgress(),
      customChars: ["𠮷"],
      dict,
    });
    expect(customSession.items).toHaveLength(1);

    let state: ShapeState = { progress: freshShapeProgress(), session: customSession };
    state = shapeReducer(state, { type: "input", value: "x", now: 1000, day: "2026-12-15" });
    const mistake = Object.values(state.progress.mistakes)[0];
    expect(mistake?.customSnapshot?.character).toBe("𠮷");

    // Even after dict is cleared (null), mistake still resolves cleanly!
    const recovered = resolveMistakeItem(mistake!, null, false);
    expect(recovered?.answer).toBe("tk");

    const pool = ["明", "国", "鹤", "春", "闻", "平", "木", "禾", "玉", "这"].map((c) =>
      makeCharItem(SHAPE_BANK_BY_CHAR.get(c)!),
    );
    const adaptive = adaptiveShapeSequence(
      pool,
      { "first:o": { key: "o", role: "first", attempts: 4, errors: 3 } },
      6,
    );
    expect(adaptive.some((i) => i.answer.startsWith("o"))).toBe(true);
  });

  test("storage stays isolated from hexi-flypy-v1 and recovers from corrupted JSON", () => {
    localStorage.setItem(STORAGE, JSON.stringify({ attempts: 99 }));
    const progress = freshShapeProgress();
    saveShapeProgress({ ...progress, attempts: 5, correct: 4 });

    expect(JSON.parse(localStorage.getItem(STORAGE)!)).toEqual({ attempts: 99 });
    expect(loadShapeProgress().attempts).toBe(5);

    localStorage.setItem(SHAPE_PROGRESS_KEY, "{broken json");
    expect(loadShapeProgress().attempts).toBe(0);

    localStorage.setItem(SHAPE_PREFS_KEY, "{broken");
    expect(loadShapePrefs().keyboardLayer).toBe("components");

    // Valid JSON with malformed nested fields must be sanitized rather than crashing consumers.
    localStorage.setItem(
      SHAPE_PROGRESS_KEY,
      JSON.stringify({
        schemaVersion: 1,
        attempts: 3,
        correct: 2,
        sessions: 1,
        completed: ["shape-strokes:root", 123],
        mistakes: {
          badNull: null,
          badMode: {
            id: "x",
            mode: "nope",
            target: "鹤",
            answer: "dn",
            misses: 1,
            streak: 0,
            lastWrongAt: 1,
          },
          good: {
            id: "sc:鹤",
            mode: "char",
            target: "鹤",
            answer: "dn",
            misses: 2,
            streak: 1,
            lastWrongAt: 10,
          },
        },
        days: { "2026-12-15": 4, bad: -5, nan: "oops" },
        keyStats: {
          bad: { key: "9", role: "root", attempts: 1, errors: 1 },
          good: { key: "d", role: "first", attempts: 2, errors: 1 },
        },
        ruleStats: {
          unknown: { ruleId: "unknown-rule", attempts: 2, errors: 1 },
          crossing: { ruleId: "crossing", attempts: 3, errors: 2 },
        },
      }),
    );
    const cleaned = loadShapeProgress();
    expect(cleaned.completed).toEqual(["shape-strokes:root"]);
    expect(Object.keys(cleaned.mistakes)).toEqual(["good"]);
    expect(cleaned.days).toEqual({ "2026-12-15": 4 });
    expect(Object.keys(cleaned.keyStats)).toEqual(["good"]);
    expect(Object.keys(cleaned.ruleStats)).toEqual(["crossing"]);
  });

  test("preserves polyphone readings in combo mistakes, guards paused reveal, and tracks ruleFilter", () => {
    const xingEntry = SHAPE_BANK_BY_CHAR.get("行")!;
    const combos = makeComboItems(xingEntry);
    expect(combos.map((c) => c.id)).toEqual(["cb:行:xk", "cb:行:hh"]);

    const secondaryMistake = {
      id: "cb:行:hh",
      mode: "combo" as const,
      target: "行:hh",
      answer: "hhii",
      misses: 1,
      streak: 0,
      lastWrongAt: 1000,
    };
    const resolved = resolveMistakeItem(secondaryMistake);
    expect(resolved?.id).toBe("cb:行:hh");
    expect(resolved?.answer).toBe("hhii");

    // Mixed mistakes session: first item is root, second item is combo; IME non-ASCII must preserve combo sound.
    const rootItem = makeRootItem(SHAPE_ROOT_BY_TOKEN.get("一")!);
    let mixed = makeSessionState([rootItem, resolved!], "mistakes");
    mixed = shapeReducer(mixed, { type: "pause" });
    mixed = shapeReducer(mixed, { type: "reveal" });
    expect(mixed.session?.revealed).toBe(false);
    expect(mixed.session?.assisted).toBe(0);

    mixed = shapeReducer(mixed, { type: "pause" });
    mixed = shapeReducer(mixed, { type: "input", value: "a", now: 1000, day: "2026-12-15" });
    expect(mixed.session?.index).toBe(1);
    mixed = shapeReducer(mixed, { type: "input", value: "hh", now: 1100, day: "2026-12-15" });
    mixed = shapeReducer(mixed, { type: "input", value: "hh中文", now: 1200, day: "2026-12-15" });
    expect(mixed.session?.input).toBe("hh");
    expect(mixed.session?.error).toContain("英文输入法");

    // Rule-filtered session preserves ruleFilter and descriptive customLabel.
    const ruleSession = createShapeSession({
      page: "random",
      progress: freshShapeProgress(),
      ruleFilter: "crossing",
    });
    expect(ruleSession.ruleFilter).toBe("crossing");
    expect(ruleSession.customLabel).toContain("相交不拆");
  });
});

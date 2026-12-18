import { shuffle } from "../practice";
import { SHAPE_BANK, SHAPE_BANK_WITH_PINYIN } from "./data/bank";
import {
  courseById,
  lookupCharEntry,
  makeCharItem,
  makeComboItem,
  makeComboItems,
  makeRootItem,
  poolForCourse,
} from "./data/courses";
import { SHAPE_ROOTS, SHAPE_ROOT_BY_ID } from "./data/roots";
import { SHAPE_RULE_MAP } from "./data/rules";
import { freshShapeProgress } from "./storage";
import {
  isLowercaseLetter,
  type ImportedRimeDict,
  type ShapeAction,
  type ShapeCharEntry,
  type ShapeDrillPage,
  type ShapeItem,
  type ShapeKeyRole,
  type ShapeKeyStat,
  type ShapeMistake,
  type ShapeMistakeSnapshot,
  type ShapePracticeMode,
  type ShapeProgressData,
  type ShapeRuleId,
  type ShapeRuleStat,
  type ShapeSession,
  type ShapeState,
  type SmallCharTier,
} from "./types";

function balancedUniqueSequence(pool: readonly ShapeItem[], count: number): ShapeItem[] {
  if (!pool.length || count <= 0) return [];
  const keys = [...new Set(pool.map((item) => item.key))];
  const buckets = new Map(keys.map((k) => [k, shuffle(pool.filter((item) => item.key === k))]));

  const items: ShapeItem[] = [];
  const seen = new Set<string>();
  const target = Math.min(count, pool.length);

  while (items.length < target) {
    let added = false;
    for (const k of shuffle(keys)) {
      const bucket = buckets.get(k);
      if (!bucket?.length) continue;
      const next = bucket.pop();
      if (next && !seen.has(next.id)) {
        items.push(next);
        seen.add(next.id);
        added = true;
        if (items.length === target) break;
      }
    }
    if (!added) break;
  }

  while (items.length < count) {
    const chunk = shuffle([...pool]);
    for (const item of chunk) {
      if (items.length >= count) break;
      if (items.at(-1)?.id === item.id && pool.length > 1) continue;
      items.push(item);
    }
  }
  return items.slice(0, count);
}

export function rankedShapeKeys(stats: Readonly<Record<string, ShapeKeyStat>>): ShapeKeyStat[] {
  return Object.values(stats).sort(
    (a, b) => b.errors / (b.attempts + 5) - a.errors / (a.attempts + 5) || b.errors - a.errors,
  );
}

export function rankedShapeRules(stats: Readonly<Record<string, ShapeRuleStat>>): ShapeRuleStat[] {
  return Object.values(stats).sort(
    (a, b) => b.errors / (b.attempts + 4) - a.errors / (a.attempts + 4) || b.errors - a.errors,
  );
}

function shapeKeyRole(item: ShapeItem, index: number): ShapeKeyRole {
  switch (item.mode) {
    case "root":
      return "root";
    case "char":
      return index === 0 ? "first" : "last";
    case "combo":
      return index < 2 ? "combo-sound" : "combo-shape";
    default: {
      const _exhaustive: never = item;
      return _exhaustive;
    }
  }
}

function matchesWeakStat(item: ShapeItem, stat: ShapeKeyStat): boolean {
  for (let i = 0; i < item.answer.length; i++) {
    if (item.answer[i] === stat.key && shapeKeyRole(item, i) === stat.role) {
      return true;
    }
  }
  return false;
}

export function adaptiveShapeSequence(
  pool: readonly ShapeItem[],
  stats: Readonly<Record<string, ShapeKeyStat>>,
  count: number,
): ShapeItem[] {
  if (!pool.length) return [];
  const candidates = shuffle([...pool]);
  const targets = rankedShapeKeys(stats)
    .filter((stat) => stat.attempts > 0 && stat.errors >= 2 && stat.errors / stat.attempts >= 0.15)
    .filter((stat) => candidates.some((item) => matchesWeakStat(item, stat)))
    .slice(0, 3);

  const items: ShapeItem[] = [];
  const seen = new Set<string>();
  const targetWeakCount = Math.min(Math.round(count * 0.4), targets.length ? 12 : 0);

  for (let i = 0; i < targetWeakCount; i++) {
    const stat = targets[i % targets.length];
    const match = candidates.find((item) => !seen.has(item.id) && matchesWeakStat(item, stat));
    if (match) {
      items.push(match);
      seen.add(match.id);
    }
  }

  const remaining = candidates.filter((item) => !seen.has(item.id));
  const fill = balancedUniqueSequence(remaining, Math.max(0, count - items.length));
  items.push(...fill);
  return shuffle(items).slice(0, count);
}

function buildHomophoneComboSequence(pool: readonly ShapeItem[], count: number): ShapeItem[] {
  const comboItems = pool.filter(
    (item): item is Extract<ShapeItem, { mode: "combo" }> => item.mode === "combo",
  );
  const bySound = new Map<string, Extract<ShapeItem, { mode: "combo" }>[]>();
  for (const item of comboItems) {
    const list = bySound.get(item.soundCode) ?? [];
    list.push(item);
    bySound.set(item.soundCode, list);
  }
  const homophoneGroups = shuffle(
    [...bySound.values()].filter((group) => group.length >= 2).map((group) => shuffle(group)),
  );

  // Interleave pairs from different homophone groups so same-sound chars appear spaced >= 2 apart.
  const firstPass: ShapeItem[] = [];
  const secondPass: ShapeItem[] = [];
  const seen = new Set<string>();

  for (const group of homophoneGroups) {
    if (firstPass.length + secondPass.length >= count) break;
    const a = group[0];
    const b = group[1];
    if (a && b && !seen.has(a.id) && !seen.has(b.id)) {
      firstPass.push(a);
      secondPass.push(b);
      seen.add(a.id);
      seen.add(b.id);
    }
  }

  const interleaved: ShapeItem[] = [];
  const chunkSize = 3;
  for (let i = 0; i < firstPass.length; i += chunkSize) {
    interleaved.push(...firstPass.slice(i, i + chunkSize));
    interleaved.push(...secondPass.slice(i, i + chunkSize));
  }

  if (interleaved.length < count) {
    const rest = comboItems.filter((item) => !seen.has(item.id));
    interleaved.push(...balancedUniqueSequence(rest, count - interleaved.length));
  }
  return interleaved.slice(0, count);
}

function makeSnapshotEntry(snapshot: ShapeMistakeSnapshot): ShapeCharEntry | null {
  const first = snapshot.shapeCode[0];
  const last = snapshot.shapeCode[1];
  if (!isLowercaseLetter(first) || !isLowercaseLetter(last)) return null;
  const fullCode = (snapshot.soundCode ?? "aa") + snapshot.shapeCode;
  return {
    character: snapshot.character,
    decomposition: [],
    firstRoot: first.toUpperCase(),
    lastRoot: last.toUpperCase(),
    firstKey: first,
    lastKey: last,
    codes: [
      {
        fullCode,
        soundCode: snapshot.soundCode ?? "aa",
        shapeCode: snapshot.shapeCode,
        pinyin: snapshot.pinyin,
        contextWord: snapshot.contextWord,
        avoidsFullCode: false,
        rare: false,
      },
    ],
    ruleId: "first-last",
    tier: "dict",
  };
}

export function resolveMistakeItem(
  mistake: ShapeMistake,
  dict?: ImportedRimeDict | null,
  acceptDictVariants = false,
): ShapeItem | null {
  if (mistake.mode === "root") {
    const root = SHAPE_ROOT_BY_ID.get(mistake.target);
    return root ? makeRootItem(root) : null;
  }
  const [char, preferredSound] = mistake.target.split(":");
  const entry =
    lookupCharEntry(char, dict) ??
    (mistake.customSnapshot ? makeSnapshotEntry(mistake.customSnapshot) : null);
  if (!entry) return null;
  if (mistake.mode === "char") return makeCharItem(entry, dict, acceptDictVariants);
  const combo = makeComboItem(entry, dict, acceptDictVariants, preferredSound);
  if (combo) return combo;
  if (mistake.customSnapshot?.soundCode) {
    return {
      id: mistake.id,
      mode: "combo",
      answer: mistake.customSnapshot.soundCode + mistake.customSnapshot.shapeCode,
      acceptedAnswers: [mistake.customSnapshot.soundCode + mistake.customSnapshot.shapeCode],
      entry,
      soundCode: mistake.customSnapshot.soundCode,
      pinyin: mistake.customSnapshot.pinyin ?? "",
      contextWord: mistake.customSnapshot.contextWord,
      key: entry.firstKey,
    };
  }
  return null;
}

export function createShapeSession(options: {
  readonly page: ShapeDrillPage;
  readonly groupId?: string;
  readonly mode?: ShapePracticeMode;
  readonly progress: ShapeProgressData;
  readonly smallTier?: SmallCharTier;
  readonly dict?: ImportedRimeDict | null;
  readonly acceptDictVariants?: boolean;
  readonly customChars?: readonly string[];
  readonly customLabel?: string;
  readonly ruleFilter?: ShapeRuleId;
}): ShapeSession {
  const {
    page,
    groupId = "shape-strokes",
    progress,
    smallTier = "all",
    dict,
    acceptDictVariants = false,
    customChars,
    customLabel,
    ruleFilter,
  } = options;

  let mode: ShapePracticeMode = options.mode ?? "char";
  let items: ShapeItem[] = [];

  if (customChars?.length) {
    const unique = [...new Set(customChars)];
    const entries = unique
      .map((ch) => lookupCharEntry(ch, dict))
      .filter((e): e is ShapeCharEntry => e !== null);
    if (mode === "combo") {
      items = entries
        .map((e) => makeComboItem(e, dict, acceptDictVariants))
        .filter((i): i is ShapeItem => i !== null);
    } else {
      mode = "char";
      items = entries.map((e) => makeCharItem(e, dict, acceptDictVariants));
    }
  } else if (page === "mistakes") {
    const mistakes = Object.values(progress.mistakes).sort((a, b) => b.misses - a.misses);
    const seenIds = new Set<string>();
    const resolved: ShapeItem[] = [];
    for (const m of mistakes) {
      const item = resolveMistakeItem(m, dict, acceptDictVariants);
      if (item && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        resolved.push(item);
      }
    }
    const count = Math.min(resolved.length * 3, 45);
    items = [];
    while (items.length < count && resolved.length > 0) {
      for (const item of shuffle(resolved)) {
        if (items.length >= count) break;
        if (items.at(-1)?.id === item.id && resolved.length > 1) continue;
        items.push(item);
      }
    }
    mode = items[0]?.mode ?? "char";
  } else if (page === "random") {
    if (ruleFilter) {
      mode = "char";
      const pool = SHAPE_BANK.filter((e) => e.ruleId === ruleFilter).map((e) =>
        makeCharItem(e, dict, acceptDictVariants),
      );
      items = adaptiveShapeSequence(
        pool,
        progress.keyStats,
        Math.min(20, Math.max(pool.length, 1)),
      );
    } else if (mode === "root") {
      const pool = SHAPE_ROOTS.map(makeRootItem);
      items = adaptiveShapeSequence(pool, progress.keyStats, 30);
    } else if (mode === "combo") {
      const pool = SHAPE_BANK_WITH_PINYIN.flatMap((e) =>
        makeComboItems(e, dict, acceptDictVariants),
      );
      items = buildHomophoneComboSequence(pool, 24);
    } else {
      mode = "char";
      const pool = SHAPE_BANK.map((e) => makeCharItem(e, dict, acceptDictVariants));
      items = adaptiveShapeSequence(pool, progress.keyStats, 30);
    }
  } else {
    const course = courseById(groupId);
    mode = options.mode && course.modes.includes(options.mode) ? options.mode : course.mainMode;
    const pool = poolForCourse({
      groupId: course.id,
      mode,
      smallTier,
      dict,
      acceptDictVariants,
    });
    if (course.id === "shape-combo") {
      items = buildHomophoneComboSequence(pool, course.roundSize);
    } else {
      items = balancedUniqueSequence(pool, course.roundSize);
    }
  }

  const resolvedLabel =
    customLabel ?? (ruleFilter ? `规则定向 · ${SHAPE_RULE_MAP[ruleFilter].title}` : undefined);

  return {
    items,
    index: 0,
    input: "",
    attempts: 0,
    correct: 0,
    failed: false,
    itemMistakes: 0,
    error: "",
    paused: false,
    done: items.length === 0,
    revealed: false,
    assisted: 0,
    activeMs: 0,
    lastAction: 0,
    page,
    groupId,
    mode,
    ...(ruleFilter ? { ruleFilter } : {}),
    ...(resolvedLabel ? { customLabel: resolvedLabel } : {}),
  };
}

function recordShapeKeys(
  stats: Readonly<Record<string, ShapeKeyStat>>,
  item: ShapeItem,
  previous: string,
  value: string,
): Record<string, ShapeKeyStat> {
  if (value.length > item.answer.length || value === previous || !value) {
    return { ...stats };
  }
  const updated: Record<string, ShapeKeyStat> = { ...stats };
  let index = 0;
  while (index < value.length && value[index] === previous[index]) index++;

  for (; index < value.length; index++) {
    const expectedChar = item.answer[index];
    if (!expectedChar || !isLowercaseLetter(expectedChar)) break;
    const role = shapeKeyRole(item, index);
    const id = `${role}:${expectedChar}`;
    const old = updated[id];
    const prefix = value.slice(0, index + 1);
    const matchesAny = item.acceptedAnswers.some((ans) => ans.startsWith(prefix));
    const wrong = !matchesAny;
    updated[id] = {
      key: expectedChar,
      role,
      attempts: (old?.attempts ?? 0) + 1,
      errors: (old?.errors ?? 0) + Number(wrong),
    };
    if (wrong) break;
  }
  return updated;
}

function recordShapeRule(
  stats: Readonly<Record<string, ShapeRuleStat>>,
  item: ShapeItem,
  wrong: boolean,
): Record<string, ShapeRuleStat> {
  if (item.mode === "root") return { ...stats };
  const ruleId = item.entry.ruleId;
  const old = stats[ruleId];
  return {
    ...stats,
    [ruleId]: {
      ruleId,
      attempts: (old?.attempts ?? 0) + 1,
      errors: (old?.errors ?? 0) + Number(wrong),
    },
  };
}

function makeMistakeRecord(
  item: ShapeItem,
  existing: ShapeMistake | undefined,
  now: number,
): ShapeMistake {
  const customSnapshot: ShapeMistakeSnapshot | undefined =
    item.mode !== "root" && item.entry.tier === "dict"
      ? {
          character: item.entry.character,
          shapeCode: item.entry.firstKey + item.entry.lastKey,
          ...(item.mode === "combo"
            ? {
                soundCode: item.soundCode,
                pinyin: item.pinyin,
                contextWord: item.contextWord,
              }
            : {}),
        }
      : existing?.customSnapshot;

  return {
    id: item.id,
    mode: item.mode,
    target:
      item.mode === "root"
        ? item.rootEntry.id
        : item.mode === "combo"
          ? `${item.entry.character}:${item.soundCode}`
          : item.entry.character,
    answer: item.answer,
    ruleId: item.mode === "root" ? undefined : item.entry.ruleId,
    misses: (existing?.misses ?? 0) + 1,
    streak: 0,
    lastWrongAt: now,
    ...(customSnapshot ? { customSnapshot } : {}),
  };
}

export function shapeReducer(state: ShapeState, action: ShapeAction): ShapeState {
  if (action.type === "reset-progress") {
    return { progress: freshShapeProgress(), session: state.session };
  }
  if (action.type === "start") {
    return { ...state, session: action.session };
  }
  if (!state.session) return state;

  const s = state.session;
  if (action.type === "pause") {
    return { ...state, session: { ...s, paused: !s.paused, lastAction: 0 } };
  }
  if (action.type === "tick") {
    return !s.paused && !s.done && s.lastAction && action.now - s.lastAction < 15000
      ? { ...state, session: { ...s, activeMs: s.activeMs + 1000 } }
      : state;
  }
  if (s.paused || s.done) return state;

  if (action.type === "reveal" || action.type === "hint") {
    return {
      ...state,
      session: {
        ...s,
        revealed: action.type === "reveal" || s.revealed,
        assisted: s.assisted + 1,
      },
    };
  }

  const item = s.items[s.index];
  if (!item) return state;

  if (/[^a-z]/i.test(action.value)) {
    return {
      ...state,
      session: {
        ...s,
        input: item.mode === "combo" && s.input.length >= 2 ? s.input.slice(0, 2) : "",
        error: "请切换到英文输入法，输入字母。",
      },
    };
  }

  const value = action.value.toLowerCase();
  if (value.length > item.answer.length) return state;

  // Pure Backspace shrink is penalty-free.
  if (s.input.startsWith(value) && value.length < s.input.length) {
    return {
      ...state,
      session: { ...s, input: value, error: "", lastAction: action.now },
    };
  }

  let keyStats = state.progress.keyStats;
  if (!s.revealed) {
    keyStats = recordShapeKeys(keyStats, item, s.input, value);
  }

  const exactMatch = item.acceptedAnswers.includes(value);
  const prefixMatch = item.acceptedAnswers.some((ans) => ans.startsWith(value));

  if (!prefixMatch) {
    const nextItemMistakes = s.itemMistakes + 1;
    const autoReveal = nextItemMistakes >= 2;
    const preserveSound =
      item.mode === "combo" && value.length > 2 && value.slice(0, 2) === item.soundCode;
    const mistakes = {
      ...state.progress.mistakes,
      [item.id]: makeMistakeRecord(item, state.progress.mistakes[item.id], action.now),
    };
    const ruleStats = !s.revealed
      ? recordShapeRule(state.progress.ruleStats, item, true)
      : state.progress.ruleStats;

    return {
      progress: {
        ...state.progress,
        attempts: state.progress.attempts + 1,
        mistakes,
        keyStats,
        ruleStats,
      },
      session: {
        ...s,
        attempts: s.attempts + 1,
        failed: true,
        itemMistakes: nextItemMistakes,
        input: preserveSound ? item.soundCode : "",
        error: preserveSound
          ? "音码正确，请看拆解重输后两位形码。"
          : autoReveal
            ? "连续出错，已展开完整按键提示。"
            : "再试一次，可对照下方拆解线索。",
        revealed: s.revealed || autoReveal,
        assisted: autoReveal && !s.revealed ? s.assisted + 1 : s.assisted,
        lastAction: action.now,
      },
    };
  }

  if (exactMatch) {
    const usedVariant = value !== item.answer;
    const mistakes = { ...state.progress.mistakes };
    const existingMistake = mistakes[item.id];
    if (existingMistake && !s.failed && !s.revealed) {
      const nextStreak = existingMistake.streak + 1;
      if (nextStreak >= 3) {
        delete mistakes[item.id];
      } else {
        mistakes[item.id] = { ...existingMistake, streak: nextStreak };
      }
    }

    const ruleStats =
      !s.revealed && !s.failed
        ? recordShapeRule(state.progress.ruleStats, item, false)
        : state.progress.ruleStats;
    const days = {
      ...state.progress.days,
      [action.day]: (state.progress.days[action.day] ?? 0) + 1,
    };

    const nextIndex = s.index + 1;
    const nextAttempts = s.attempts + 1;
    const nextCorrect = s.correct + 1;
    const done = nextIndex === s.items.length;

    let completed = state.progress.completed;
    if (done && s.page === "practice" && nextCorrect / nextAttempts >= 0.9 && s.assisted === 0) {
      const tag = `${s.groupId}:${s.mode}`;
      if (!completed.includes(tag)) {
        completed = [...completed, tag];
      }
    }

    return {
      progress: {
        ...state.progress,
        attempts: state.progress.attempts + 1,
        correct: state.progress.correct + 1,
        sessions: done ? state.progress.sessions + 1 : state.progress.sessions,
        completed,
        mistakes,
        days,
        keyStats,
        ruleStats,
      },
      session: {
        ...s,
        index: nextIndex,
        input: "",
        attempts: nextAttempts,
        correct: nextCorrect,
        failed: false,
        itemMistakes: 0,
        error: "",
        done,
        revealed: false,
        lastAction: action.now,
        lastReview: { item, matchedCode: value, usedVariant },
      },
    };
  }

  return {
    progress: {
      ...state.progress,
      keyStats,
    },
    session: {
      ...s,
      input: value,
      error: "",
      lastAction: action.now,
    },
  };
}

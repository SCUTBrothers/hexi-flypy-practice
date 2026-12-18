import {
  isLowercaseLetter,
  isShapeRuleId,
  type KeyboardLayer,
  type ShapeKeyRole,
  type ShapeKeyStat,
  type ShapeMistake,
  type ShapeMistakeSnapshot,
  type ShapePracticeMode,
  type ShapePrefs,
  type ShapeProgressData,
  type ShapeRuleStat,
  type SmallCharTier,
} from "./types";

export const SHAPE_PROGRESS_KEY = "hexi-shape-v1";
export const SHAPE_PREFS_KEY = "hexi-shape-prefs-v1";

export function freshShapeProgress(): ShapeProgressData {
  return {
    schemaVersion: 1,
    attempts: 0,
    correct: 0,
    sessions: 0,
    completed: [],
    mistakes: {},
    days: {},
    keyStats: {},
    ruleStats: {},
  };
}

function defaultShapePrefs(): ShapePrefs {
  return {
    schemaVersion: 1,
    splitHint: false,
    mnemonicHint: true,
    showKeyboard: true,
    keyboardLayer: "components",
    acceptDictVariants: true,
    smallTier: "all",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isPracticeMode(value: unknown): value is ShapePracticeMode {
  return value === "root" || value === "char" || value === "combo";
}

function isKeyRole(value: unknown): value is ShapeKeyRole {
  return (
    value === "root" ||
    value === "first" ||
    value === "last" ||
    value === "combo-sound" ||
    value === "combo-shape"
  );
}

function isKeyboardLayer(value: unknown): value is KeyboardLayer {
  return value === "components" || value === "mnemonics" || value === "small";
}

function isSmallCharTier(value: unknown): value is SmallCharTier {
  return value === "all" || value === "common" || value === "rare";
}

function parseMistakeSnapshot(raw: unknown): ShapeMistakeSnapshot | undefined {
  if (!isRecord(raw)) return undefined;
  if (typeof raw.character !== "string" || !raw.character) return undefined;
  if (
    typeof raw.shapeCode !== "string" ||
    raw.shapeCode.length !== 2 ||
    !isLowercaseLetter(raw.shapeCode[0]) ||
    !isLowercaseLetter(raw.shapeCode[1])
  ) {
    return undefined;
  }
  return {
    character: raw.character,
    shapeCode: raw.shapeCode,
    ...(typeof raw.soundCode === "string" && /^[a-z]{2}$/.test(raw.soundCode)
      ? { soundCode: raw.soundCode }
      : {}),
    ...(typeof raw.pinyin === "string" ? { pinyin: raw.pinyin } : {}),
    ...(typeof raw.contextWord === "string" ? { contextWord: raw.contextWord } : {}),
  };
}

function sanitizeMistakes(raw: unknown): Record<string, ShapeMistake> {
  const out: Record<string, ShapeMistake> = {};
  if (!isRecord(raw)) return out;
  for (const [key, item] of Object.entries(raw)) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id !== "string" ||
      !item.id ||
      !isPracticeMode(item.mode) ||
      typeof item.target !== "string" ||
      !item.target ||
      typeof item.answer !== "string" ||
      !item.answer ||
      !isNonNegFinite(item.misses) ||
      !isNonNegFinite(item.streak) ||
      !isNonNegFinite(item.lastWrongAt)
    ) {
      continue;
    }
    const customSnapshot = parseMistakeSnapshot(item.customSnapshot);
    out[key] = {
      id: item.id,
      mode: item.mode,
      target: item.target,
      answer: item.answer,
      ...(isShapeRuleId(item.ruleId) ? { ruleId: item.ruleId } : {}),
      misses: item.misses,
      streak: item.streak,
      lastWrongAt: item.lastWrongAt,
      ...(customSnapshot ? { customSnapshot } : {}),
    };
  }
  return out;
}

function sanitizeDays(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(raw)) return out;
  for (const [day, count] of Object.entries(raw)) {
    if (isNonNegFinite(count)) out[day] = count;
  }
  return out;
}

function sanitizeKeyStats(raw: unknown): Record<string, ShapeKeyStat> {
  const out: Record<string, ShapeKeyStat> = {};
  if (!isRecord(raw)) return out;
  for (const [id, item] of Object.entries(raw)) {
    if (!isRecord(item)) continue;
    if (
      typeof item.key !== "string" ||
      !isLowercaseLetter(item.key) ||
      !isKeyRole(item.role) ||
      !isNonNegFinite(item.attempts) ||
      !isNonNegFinite(item.errors)
    ) {
      continue;
    }
    out[id] = {
      key: item.key,
      role: item.role,
      attempts: item.attempts,
      errors: item.errors,
    };
  }
  return out;
}

function sanitizeRuleStats(raw: unknown): Record<string, ShapeRuleStat> {
  const out: Record<string, ShapeRuleStat> = {};
  if (!isRecord(raw)) return out;
  for (const [id, item] of Object.entries(raw)) {
    if (!isRecord(item)) continue;
    if (
      !isShapeRuleId(item.ruleId) ||
      !isNonNegFinite(item.attempts) ||
      !isNonNegFinite(item.errors)
    ) {
      continue;
    }
    out[id] = {
      ruleId: item.ruleId,
      attempts: item.attempts,
      errors: item.errors,
    };
  }
  return out;
}

export function loadShapeProgress(): ShapeProgressData {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SHAPE_PROGRESS_KEY) || "null");
    if (
      isRecord(raw) &&
      isNonNegFinite(raw.attempts) &&
      isNonNegFinite(raw.correct) &&
      Array.isArray(raw.completed) &&
      isRecord(raw.mistakes) &&
      isRecord(raw.days)
    ) {
      const base = freshShapeProgress();
      return {
        ...base,
        attempts: raw.attempts,
        correct: raw.correct,
        sessions: isNonNegFinite(raw.sessions) ? raw.sessions : 0,
        completed: raw.completed.filter((v): v is string => typeof v === "string"),
        mistakes: sanitizeMistakes(raw.mistakes),
        days: sanitizeDays(raw.days),
        keyStats: sanitizeKeyStats(raw.keyStats),
        ruleStats: sanitizeRuleStats(raw.ruleStats),
      };
    }
  } catch {
    /* Unavailable or corrupted storage falls back cleanly. */
  }
  return freshShapeProgress();
}

export function saveShapeProgress(progress: ShapeProgressData): boolean {
  try {
    localStorage.setItem(SHAPE_PROGRESS_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function loadShapePrefs(): ShapePrefs {
  const fallback = defaultShapePrefs();
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SHAPE_PREFS_KEY) || "null");
    if (!isRecord(raw)) return fallback;
    return {
      schemaVersion: 1,
      splitHint: typeof raw.splitHint === "boolean" ? raw.splitHint : fallback.splitHint,
      mnemonicHint:
        typeof raw.mnemonicHint === "boolean" ? raw.mnemonicHint : fallback.mnemonicHint,
      showKeyboard:
        typeof raw.showKeyboard === "boolean" ? raw.showKeyboard : fallback.showKeyboard,
      keyboardLayer: isKeyboardLayer(raw.keyboardLayer)
        ? raw.keyboardLayer
        : fallback.keyboardLayer,
      acceptDictVariants:
        typeof raw.acceptDictVariants === "boolean"
          ? raw.acceptDictVariants
          : fallback.acceptDictVariants,
      smallTier: isSmallCharTier(raw.smallTier) ? raw.smallTier : fallback.smallTier,
    };
  } catch {
    return fallback;
  }
}

export function saveShapePrefs(prefs: ShapePrefs): void {
  try {
    localStorage.setItem(SHAPE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* Preferences are optional when storage is unavailable. */
  }
}

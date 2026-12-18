import {
  HARD_COMPONENT_ROOTS,
  LOWER_COMPONENT_KEYS,
  SHAPE_COURSES,
  SPECIAL_EXPLANATIONS,
  UPPER_COMPONENT_KEYS,
} from "./rules";
import { SHAPE_ROOTS, SHAPE_ROOT_BY_TOKEN } from "./roots";
import { SHAPE_BANK, SHAPE_BANK_BY_CHAR, SHAPE_BANK_WITH_PINYIN } from "./bank";
import { normalizeRootToken } from "../explain";
import {
  isLowercaseLetter,
  type ImportedRimeDict,
  type LowercaseLetter,
  type ShapeCharEntry,
  type ShapeCourse,
  type ShapeItem,
  type ShapePracticeMode,
  type ShapeRootEntry,
  type SmallCharTier,
} from "../types";

export function courseById(groupId: string): ShapeCourse {
  return SHAPE_COURSES.find((c) => c.id === groupId) ?? SHAPE_COURSES[0];
}

export function rootsForCourse(
  groupId: string,
  smallTier: SmallCharTier = "all",
): readonly ShapeRootEntry[] {
  switch (groupId) {
    case "shape-strokes":
      return SHAPE_ROOTS.filter((r) => r.kind === "stroke");
    case "shape-comp-hard":
      return SHAPE_ROOTS.filter((r) => r.kind === "component" && HARD_COMPONENT_ROOTS.has(r.root));
    case "shape-comp-upper":
      return SHAPE_ROOTS.filter(
        (r) =>
          r.kind === "component" &&
          !HARD_COMPONENT_ROOTS.has(r.root) &&
          UPPER_COMPONENT_KEYS.has(r.key),
      );
    case "shape-comp-lower":
      return SHAPE_ROOTS.filter(
        (r) =>
          r.kind === "component" &&
          !HARD_COMPONENT_ROOTS.has(r.root) &&
          LOWER_COMPONENT_KEYS.has(r.key),
      );
    case "shape-small-iuv":
      return SHAPE_ROOTS.filter(
        (r) => r.kind === "small" && (r.key === "i" || r.key === "u" || r.key === "v"),
      );
    case "shape-small-all": {
      const rest = SHAPE_ROOTS.filter(
        (r) => r.kind === "small" && r.key !== "i" && r.key !== "u" && r.key !== "v",
      );
      if (smallTier === "common") return rest.filter((r) => !r.isRareSmall);
      if (smallTier === "rare") return rest.filter((r) => Boolean(r.isRareSmall));
      return rest;
    }
    default:
      return SHAPE_ROOTS;
  }
}

export function makeRootItem(rootEntry: ShapeRootEntry): ShapeItem {
  return {
    id: `sr:${rootEntry.id}`,
    mode: "root",
    answer: rootEntry.key,
    acceptedAnswers: [rootEntry.key],
    rootEntry,
    key: rootEntry.key,
  };
}

function collectAcceptedShapes(
  entry: ShapeCharEntry,
  dict?: ImportedRimeDict | null,
  acceptDictVariants = false,
): readonly string[] {
  const standard = entry.firstKey + entry.lastKey;
  if (!acceptDictVariants || !dict) return [standard];
  const extras = dict.entries.get(entry.character);
  if (!extras?.length) return [standard];
  const set = new Set<string>([standard]);
  for (const row of extras) {
    if (row.shape.length === 2) set.add(row.shape);
  }
  return [...set];
}

export function makeCharItem(
  entry: ShapeCharEntry,
  dict?: ImportedRimeDict | null,
  acceptDictVariants = false,
): ShapeItem {
  const answer = entry.firstKey + entry.lastKey;
  return {
    id: `sc:${entry.character}`,
    mode: "char",
    answer,
    acceptedAnswers: collectAcceptedShapes(entry, dict, acceptDictVariants),
    entry,
    key: entry.firstKey,
  };
}

export function makeComboItem(
  entry: ShapeCharEntry,
  dict?: ImportedRimeDict | null,
  acceptDictVariants = false,
  preferredSoundCode?: string,
): ShapeItem | null {
  const matched = preferredSoundCode
    ? entry.codes.find((c) => c.soundCode === preferredSoundCode && Boolean(c.pinyin))
    : undefined;
  const primary =
    matched ??
    entry.codes.find((c) => Boolean(c.pinyin) && !c.rare) ??
    entry.codes.find((c) => Boolean(c.pinyin));
  if (!primary?.pinyin) return null;
  const standard = primary.soundCode + primary.shapeCode;
  const accepted = new Set<string>([standard]);
  if (acceptDictVariants && dict) {
    const extras = dict.entries.get(entry.character);
    if (extras) {
      for (const row of extras) {
        if (row.sound === primary.soundCode && row.shape.length === 2) {
          accepted.add(row.sound + row.shape);
        }
      }
    }
  }
  return {
    id: `cb:${entry.character}:${primary.soundCode}`,
    mode: "combo",
    answer: standard,
    acceptedAnswers: [...accepted],
    entry,
    soundCode: primary.soundCode,
    pinyin: primary.pinyin,
    contextWord: primary.contextWord,
    key: entry.firstKey,
  };
}

export function makeComboItems(
  entry: ShapeCharEntry,
  dict?: ImportedRimeDict | null,
  acceptDictVariants = false,
): ShapeItem[] {
  const nonRare = entry.codes.filter((c) => Boolean(c.pinyin) && !c.rare);
  const candidates = nonRare.length ? nonRare : entry.codes.filter((c) => Boolean(c.pinyin));
  const seenSounds = new Set<string>();
  const out: ShapeItem[] = [];
  for (const code of candidates) {
    if (seenSounds.has(code.soundCode)) continue;
    seenSounds.add(code.soundCode);
    const item = makeComboItem(entry, dict, acceptDictVariants, code.soundCode);
    if (item) out.push(item);
  }
  return out;
}

function makeDictEntryFromRime(character: string, dict: ImportedRimeDict): ShapeCharEntry | null {
  const rows = dict.entries.get(character);
  if (!rows?.length) return null;
  const twoKey = rows.find((r) => r.shape.length === 2);
  if (!twoKey) return null;
  const first = twoKey.shape[0];
  const last = twoKey.shape[1];
  if (!isLowercaseLetter(first) || !isLowercaseLetter(last)) return null;
  return {
    character,
    decomposition: [],
    firstRoot: first.toUpperCase(),
    lastRoot: last.toUpperCase(),
    firstKey: first,
    lastKey: last,
    codes: rows
      .filter((r) => r.shape.length === 2)
      .map((r) => ({
        fullCode: r.sound + r.shape,
        soundCode: r.sound,
        shapeCode: r.shape,
        avoidsFullCode: false,
        rare: false,
      })),
    ruleId: "first-last",
    tier: "dict",
  };
}

export function lookupCharEntry(
  character: string,
  dict?: ImportedRimeDict | null,
): ShapeCharEntry | null {
  const builtin = SHAPE_BANK_BY_CHAR.get(character);
  if (builtin) return builtin;
  if (dict) return makeDictEntryFromRime(character, dict);
  return null;
}

function matchesRootSet(entry: ShapeCharEntry, rootTokens: ReadonlySet<string>): boolean {
  const first = normalizeRootToken(entry.firstRoot).root;
  const last = normalizeRootToken(entry.lastRoot).root;
  return rootTokens.has(first) || rootTokens.has(last);
}

export function charEntriesForCourse(groupId: string): readonly ShapeCharEntry[] {
  if (groupId === "shape-rules") {
    const specialChars = new Set(Object.keys(SPECIAL_EXPLANATIONS));
    return SHAPE_BANK.filter(
      (entry) =>
        specialChars.has(entry.character) ||
        entry.ruleId !== "first-last" ||
        SHAPE_ROOT_BY_TOKEN.has(entry.character),
    );
  }
  if (groupId === "shape-combo") {
    return SHAPE_BANK_WITH_PINYIN;
  }
  const targetRoots = rootsForCourse(groupId, "all");
  const tokenSet = new Set(targetRoots.map((r) => r.root));
  const exact = SHAPE_BANK.filter((entry) => matchesRootSet(entry, tokenSet));
  if (exact.length >= 20) return exact;
  const keySet = new Set<LowercaseLetter>(targetRoots.map((r) => r.key));
  return SHAPE_BANK.filter((entry) => keySet.has(entry.firstKey) || keySet.has(entry.lastKey));
}

export function poolForCourse(options: {
  readonly groupId: string;
  readonly mode: ShapePracticeMode;
  readonly smallTier?: SmallCharTier;
  readonly dict?: ImportedRimeDict | null;
  readonly acceptDictVariants?: boolean;
}): ShapeItem[] {
  const { groupId, mode, smallTier = "all", dict, acceptDictVariants = false } = options;
  if (mode === "root") {
    return rootsForCourse(groupId, smallTier).map(makeRootItem);
  }
  if (mode === "combo") {
    return SHAPE_BANK_WITH_PINYIN.flatMap((entry) =>
      makeComboItems(entry, dict, acceptDictVariants),
    );
  }
  return charEntriesForCourse(groupId).map((entry) =>
    makeCharItem(entry, dict, acceptDictVariants),
  );
}

export function courseForKey(key: LowercaseLetter): ShapeCourse {
  const compHard = rootsForCourse("shape-comp-hard").some((r) => r.key === key);
  if (compHard) return courseById("shape-comp-hard");
  if (UPPER_COMPONENT_KEYS.has(key)) return courseById("shape-comp-upper");
  return courseById("shape-comp-lower");
}

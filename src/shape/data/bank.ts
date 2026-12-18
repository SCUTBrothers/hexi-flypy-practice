import rawBank from "./bank.json";
import {
  isLowercaseLetter,
  isShapeRuleId,
  type ShapeCharEntry,
  type ShapeCodeVariant,
  type ShapeRuleId,
} from "../types";

function parseRuleId(value: string): ShapeRuleId {
  return isShapeRuleId(value) ? value : "first-last";
}

function parseTier(value: string): "core" | "common" | "dict" {
  if (value === "core" || value === "common" || value === "dict") return value;
  return "common";
}

export const SHAPE_BANK_VERIFIED_AT = rawBank.verifiedAt;

export const SHAPE_BANK: readonly ShapeCharEntry[] = rawBank.entries.map((raw) => {
  if (!isLowercaseLetter(raw.firstKey) || !isLowercaseLetter(raw.lastKey)) {
    throw new Error(`Invalid keys in bank.json for ${raw.character}`);
  }
  const codes: ShapeCodeVariant[] = raw.codes.map((c) => ({
    fullCode: c.fullCode,
    soundCode: c.soundCode,
    shapeCode: c.shapeCode,
    ...("pinyin" in c && typeof c.pinyin === "string" ? { pinyin: c.pinyin } : {}),
    ...("contextWord" in c && typeof c.contextWord === "string"
      ? { contextWord: c.contextWord }
      : {}),
    avoidsFullCode: Boolean(c.avoidsFullCode),
    rare: Boolean(c.rare),
  }));

  return {
    character: raw.character,
    decomposition: raw.decomposition,
    firstRoot: raw.firstRoot,
    lastRoot: raw.lastRoot,
    firstKey: raw.firstKey,
    lastKey: raw.lastKey,
    codes,
    ruleId: parseRuleId(raw.ruleId),
    tier: parseTier(raw.tier),
  };
});

export const SHAPE_BANK_BY_CHAR: ReadonlyMap<string, ShapeCharEntry> = new Map(
  SHAPE_BANK.map((entry) => [entry.character, entry]),
);

export const SHAPE_BANK_WITH_PINYIN: readonly ShapeCharEntry[] = SHAPE_BANK.filter((entry) =>
  entry.codes.some((code) => Boolean(code.pinyin)),
);

import {
  ALPHABET,
  isLowercaseLetter,
  type LowercaseLetter,
  type ShapeCharEntry,
  type ShapeRootEntry,
} from "./types";
import { ROOT_ALIASES, SHAPE_ROOTS, SHAPE_ROOT_BY_TOKEN, SHAPE_ROOTS_BY_KEY } from "./data/roots";
import { SHAPE_RULE_MAP, SPECIAL_EXPLANATIONS } from "./data/rules";

type NormalizedToken = {
  readonly root: string;
  readonly reading?: string;
};

export function normalizeRootToken(raw: string): NormalizedToken {
  const plain = raw.trim();
  const aliased = ROOT_ALIASES[plain] ?? plain;
  if (SHAPE_ROOT_BY_TOKEN.has(aliased)) return { root: aliased };
  for (const entry of SHAPE_ROOTS) {
    if (aliased.startsWith(entry.root)) {
      const suffix = aliased.slice(entry.root.length);
      if (suffix && /^[A-Za-z\u00C0-\u024F]+$/.test(suffix)) {
        return { root: entry.root, reading: suffix };
      }
    }
  }
  return { root: aliased };
}

export function findShapeRoot(raw: string): ShapeRootEntry | undefined {
  const { root } = normalizeRootToken(raw);
  return SHAPE_ROOT_BY_TOKEN.get(root);
}

type RootReasonDetail = {
  readonly raw: string;
  readonly normalizedRoot: string;
  readonly reading?: string;
  readonly key: LowercaseLetter;
  readonly entry?: ShapeRootEntry;
  readonly conflict: boolean;
  readonly reason: string;
};

export function explainShapeRoot(raw: string, expectedKey: LowercaseLetter): RootReasonDetail {
  const { root: normalizedRoot, reading } = normalizeRootToken(raw);
  const entry = SHAPE_ROOT_BY_TOKEN.get(normalizedRoot);
  if (!entry) {
    return {
      raw,
      normalizedRoot,
      reading,
      key: expectedKey,
      conflict: false,
      reason: `字根表未收录此写法，沿用形码 ${expectedKey.toUpperCase()}。`,
    };
  }
  if (entry.key !== expectedKey) {
    return {
      raw,
      normalizedRoot,
      reading,
      key: expectedKey,
      entry,
      conflict: true,
      reason: `字根表记 ${entry.key.toUpperCase()}，当前编码为 ${expectedKey.toUpperCase()}，请核对。`,
    };
  }
  return {
    raw,
    normalizedRoot,
    reading,
    key: expectedKey,
    entry,
    conflict: false,
    reason: entry.hint,
  };
}

type DualRoleWarning = {
  readonly char: string;
  readonly asRootKey: LowercaseLetter;
  readonly asStandaloneCode: string;
  readonly summary: string;
};

type ShapeExplanation = {
  readonly ruleId: ShapeCharEntry["ruleId"];
  readonly ruleTitle: string;
  readonly selectionReason: string;
  readonly first: RootReasonDetail;
  readonly last: RootReasonDetail;
  readonly sameFirstLast: boolean;
  readonly dualRoleWarning?: DualRoleWarning;
};

function getDualRoleWarning(entry: ShapeCharEntry): DualRoleWarning | undefined {
  const selfRoot = SHAPE_ROOT_BY_TOKEN.get(entry.character);
  if (!selfRoot || selfRoot.kind === "stroke") return undefined;
  const standalone = (entry.firstKey + entry.lastKey).toUpperCase();
  return {
    char: entry.character,
    asRootKey: selfRoot.key,
    asStandaloneCode: standalone,
    summary: `作字根记 ${selfRoot.key.toUpperCase()}；独立成字拆 ${standalone}`,
  };
}

export function buildShapeExplanation(entry: ShapeCharEntry): ShapeExplanation {
  const shapeCode = entry.firstKey + entry.lastKey;
  const special = SPECIAL_EXPLANATIONS[entry.character];
  const rule = SHAPE_RULE_MAP[entry.ruleId];

  let selectionReason: string;
  if (special && special.code === shapeCode) {
    selectionReason = special.reason;
  } else if (entry.decomposition.length === 1 && entry.firstKey === entry.lastKey) {
    selectionReason = "单笔画字，重复同一笔画码补足两位。";
  } else if (entry.tier === "dict" || entry.decomposition.length === 0) {
    selectionReason = `来自本地词典编码，首形 ${entry.firstKey.toUpperCase()}、末形 ${entry.lastKey.toUpperCase()}（无逐根拆分步骤）。`;
  } else {
    const firstClean = normalizeRootToken(entry.firstRoot).root;
    const lastClean = normalizeRootToken(entry.lastRoot).root;
    selectionReason = `取首「${firstClean}」和末「${lastClean}」${entry.decomposition.length > 2 ? "，略去中间字根" : ""}。`;
  }

  const first = explainShapeRoot(entry.firstRoot, entry.firstKey);
  const last = explainShapeRoot(entry.lastRoot, entry.lastKey);
  const sameFirstLast = first.normalizedRoot === last.normalizedRoot && first.key === last.key;

  return {
    ruleId: entry.ruleId,
    ruleTitle: rule.title,
    selectionReason,
    first,
    last,
    sameFirstLast,
    dualRoleWarning: getDualRoleWarning(entry),
  };
}

export function searchShapeRootKeys(query: string): readonly LowercaseLetter[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return ALPHABET;
  if (isLowercaseLetter(trimmed)) return [trimmed];
  return ALPHABET.filter((key) =>
    SHAPE_ROOTS_BY_KEY[key].some((entry) =>
      `${entry.root} ${entry.spokenName} ${entry.hint} ${entry.groupMnemonic}`
        .toLowerCase()
        .includes(trimmed),
    ),
  );
}

const HAN_CHAR_RE = /^(?:\p{Unified_Ideograph}|〇)$/u;

export function isHanCharacter(char: string): boolean {
  return Array.from(char).length === 1 && HAN_CHAR_RE.test(char);
}

export function extractHanCharacters(
  text: string,
  limit = 40,
): {
  readonly chars: readonly string[];
  readonly ignoredCount: number;
  readonly truncated: boolean;
} {
  const all = Array.from(text.normalize("NFC"));
  const chars: string[] = [];
  let ignoredCount = 0;
  let truncated = false;
  for (const ch of all) {
    if (isHanCharacter(ch)) {
      if (chars.length < limit) {
        chars.push(ch);
      } else {
        truncated = true;
      }
    } else if (ch.trim()) {
      ignoredCount++;
    }
  }
  return { chars, ignoredCount, truncated };
}

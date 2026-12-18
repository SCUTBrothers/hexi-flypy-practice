export const ALPHABET = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
  "r",
  "s",
  "t",
  "u",
  "v",
  "w",
  "x",
  "y",
  "z",
] as const;

export type LowercaseLetter = (typeof ALPHABET)[number];

const LETTER_SET: ReadonlySet<string> = new Set(ALPHABET);

export function isLowercaseLetter(value: string): value is LowercaseLetter {
  return value.length === 1 && LETTER_SET.has(value);
}

export type RootKind = "stroke" | "component" | "small";

export type ShapeRuleId =
  | "first-last"
  | "crossing"
  | "insertion"
  | "walking"
  | "derived"
  | "single";

const SHAPE_RULE_SET: ReadonlySet<string> = new Set<ShapeRuleId>([
  "first-last",
  "crossing",
  "insertion",
  "walking",
  "derived",
  "single",
]);

export function isShapeRuleId(value: unknown): value is ShapeRuleId {
  return typeof value === "string" && SHAPE_RULE_SET.has(value);
}

export type ShapePage = "practice" | "random" | "mistakes" | "layout";
export type ShapeDrillPage = Exclude<ShapePage, "layout">;
export type ShapePracticeMode = "root" | "char" | "combo";
export type ShapeKeyRole = "root" | "first" | "last" | "combo-sound" | "combo-shape";
export type KeyboardLayer = "components" | "mnemonics" | "small";
export type SmallCharTier = "all" | "common" | "rare";

export type SvgGlyphId =
  | "rad-dao"
  | "rad-xiao"
  | "rad-xing"
  | "rad-xin"
  | "rad-niu"
  | "rad-zhu"
  | "rad-yang-1"
  | "rad-yang-2"
  | "rad-zu"
  | "ext-a-yi"
  | "uro-si"
  | "uro-shou"
  | "uro-feng"
  | "uro-juan"
  | "ext-b-you"
  | "ext-b-yi"
  | "stroke-zhe"
  | "stroke-na";

export type RootGlyphSpec =
  | { readonly kind: "text" }
  | { readonly kind: "svg"; readonly svgId: SvgGlyphId }
  | {
      readonly kind: "descriptive";
      readonly baseChar: string;
      readonly position: "上" | "下" | "左";
      readonly sampleChars: readonly string[];
    };

export type ShapeRootEntry = {
  readonly id: string;
  readonly key: LowercaseLetter;
  readonly root: string;
  readonly kind: RootKind;
  readonly groupMnemonic: string;
  readonly hint: string;
  readonly spokenName: string;
  readonly speechText: string;
  readonly glyph: RootGlyphSpec;
  readonly isRareSmall?: boolean;
};

export type ShapeCodeVariant = {
  readonly fullCode: string;
  readonly soundCode: string;
  readonly shapeCode: string;
  readonly pinyin?: string;
  readonly contextWord?: string;
  readonly avoidsFullCode: boolean;
  readonly rare: boolean;
};

export type ShapeCharEntry = {
  readonly character: string;
  readonly decomposition: readonly string[];
  readonly firstRoot: string;
  readonly lastRoot: string;
  readonly firstKey: LowercaseLetter;
  readonly lastKey: LowercaseLetter;
  readonly codes: readonly ShapeCodeVariant[];
  readonly ruleId: ShapeRuleId;
  readonly tier: "core" | "common" | "dict";
};

export type ShapeItem =
  | {
      readonly id: string;
      readonly mode: "root";
      readonly answer: LowercaseLetter;
      readonly acceptedAnswers: readonly string[];
      readonly rootEntry: ShapeRootEntry;
      readonly key: LowercaseLetter;
    }
  | {
      readonly id: string;
      readonly mode: "char";
      readonly answer: string;
      readonly acceptedAnswers: readonly string[];
      readonly entry: ShapeCharEntry;
      readonly key: LowercaseLetter;
    }
  | {
      readonly id: string;
      readonly mode: "combo";
      readonly answer: string;
      readonly acceptedAnswers: readonly string[];
      readonly entry: ShapeCharEntry;
      readonly soundCode: string;
      readonly pinyin: string;
      readonly contextWord?: string;
      readonly key: LowercaseLetter;
    };

export type ShapeMistakeSnapshot = {
  readonly character: string;
  readonly soundCode?: string;
  readonly pinyin?: string;
  readonly contextWord?: string;
  readonly shapeCode: string;
};

export type ShapeMistake = {
  readonly id: string;
  readonly mode: ShapePracticeMode;
  readonly target: string;
  readonly answer: string;
  readonly ruleId?: ShapeRuleId;
  readonly misses: number;
  readonly streak: number;
  readonly lastWrongAt: number;
  readonly customSnapshot?: ShapeMistakeSnapshot;
};

export type ShapeKeyStat = {
  readonly key: LowercaseLetter;
  readonly role: ShapeKeyRole;
  readonly attempts: number;
  readonly errors: number;
};

export type ShapeRuleStat = {
  readonly ruleId: ShapeRuleId;
  readonly attempts: number;
  readonly errors: number;
};

export type ShapeProgressData = {
  readonly schemaVersion: 1;
  readonly attempts: number;
  readonly correct: number;
  readonly sessions: number;
  readonly completed: readonly string[];
  readonly mistakes: Readonly<Record<string, ShapeMistake>>;
  readonly days: Readonly<Record<string, number>>;
  readonly keyStats: Readonly<Record<string, ShapeKeyStat>>;
  readonly ruleStats: Readonly<Record<string, ShapeRuleStat>>;
};

export type ShapePrefs = {
  readonly schemaVersion: 1;
  readonly splitHint: boolean;
  readonly mnemonicHint: boolean;
  readonly showKeyboard: boolean;
  readonly keyboardLayer: KeyboardLayer;
  readonly acceptDictVariants: boolean;
  readonly smallTier: SmallCharTier;
};

export type ShapeReview = {
  readonly item: ShapeItem;
  readonly matchedCode: string;
  readonly usedVariant: boolean;
};

export type ShapeSession = {
  readonly items: readonly ShapeItem[];
  readonly index: number;
  readonly input: string;
  readonly attempts: number;
  readonly correct: number;
  readonly failed: boolean;
  readonly itemMistakes: number;
  readonly error: string;
  readonly paused: boolean;
  readonly done: boolean;
  readonly revealed: boolean;
  readonly assisted: number;
  readonly activeMs: number;
  readonly lastAction: number;
  readonly lastReview?: ShapeReview;
  readonly page: ShapeDrillPage;
  readonly groupId: string;
  readonly mode: ShapePracticeMode;
  readonly ruleFilter?: ShapeRuleId;
  readonly customLabel?: string;
};

export type ShapeState = {
  readonly progress: ShapeProgressData;
  readonly session: ShapeSession | null;
};

export type ShapeAction =
  | { readonly type: "start"; readonly session: ShapeSession | null }
  | { readonly type: "input"; readonly value: string; readonly now: number; readonly day: string }
  | { readonly type: "pause" }
  | { readonly type: "reveal" }
  | { readonly type: "hint" }
  | { readonly type: "tick"; readonly now: number }
  | { readonly type: "reset-progress" };

export type RimeCodeEntry = {
  readonly sound: string;
  readonly shape: string;
  readonly weight: number;
};

export type RimeDictMeta = {
  readonly fileName: string;
  readonly importedAt: string;
  readonly charCount: number;
  readonly entryCount: number;
  readonly format: "tilde" | "four-code" | "mixed";
  readonly storage: "indexeddb" | "memory";
};

export type ImportedRimeDict = {
  readonly meta: RimeDictMeta;
  readonly entries: ReadonlyMap<string, readonly RimeCodeEntry[]>;
};

export type ShapeCourse = {
  readonly id: string;
  readonly number: string;
  readonly label: string;
  readonly subtitle: string;
  readonly description: string;
  readonly mainMode: ShapePracticeMode;
  readonly modes: readonly ShapePracticeMode[];
  readonly roundSize: number;
  readonly highlightKeys: string;
};

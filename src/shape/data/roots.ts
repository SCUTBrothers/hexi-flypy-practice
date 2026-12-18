import rawNotes from "./root-notes.json";
import {
  isLowercaseLetter,
  type LowercaseLetter,
  type RootGlyphSpec,
  type RootKind,
  type ShapeRootEntry,
  type SvgGlyphId,
} from "../types";

export const ROOT_ALIASES: Readonly<Record<string, string>> = {
  横: "一",
  竖: "丨",
  撇: "丿",
  点: "丶",
  折: "乛",
  捺: "乀",
  ㄟ: "乀",
  "㇏": "乀",
  "⻌": "辶",
  "⻍": "辶",
  "⻏": "阝",
  鳥: "鸟",
  馬: "马",
  魚: "鱼",
  車: "车",
  糹: "纟",
  飠: "饣",
  門: "门",
  釒: "钅",
  即左: "既左",
};

const COMPONENT_HINTS: Readonly<Record<string, string>> = {
  鱼: "A 像鱼。",
  冖: "秃宝盖，记“宝” b。",
  宀: "宝盖头，记“宝” b。",
  丷: "倒八，记“八” b。",
  疒: "病字旁，记“病” b。",
  勹: "读 bāo，记 b。",
  比左: "比的左边，联系匕 b。",
  艹: "草字头，记“草” c。",
  廾: "与草字头同组，记 C。",
  冫: "两点水，记“点” d。",
  氵: "三点水，记“点” d。",
  刂: "立刀旁，记“刀” d。",
  "⺈": "刀字头，记“刀” d。",
  阝: "耳刀旁，记“耳” e。",
  卩: "单耳旁，记“耳” e。",
  彐: "彐像 E。",
  山: "山像转过来的 E。",
  见下: "见的下部，联系“儿” e。",
  扌: "提手旁，记“扶” f。",
  龶: "丰的变形，记“丰” f。",
  寿上: "寿的上部，和丰同记 F。",
  带上: "带的上部，和丰同记 F。",
  缶: "读 fǒu，记 f。",
  艮: "读 gèn，记 g。",
  鬼: "鬼 guǐ，记 g。",
  革: "革 gé，记 g。",
  骨: "骨 gǔ，记 g。",
  既左: "既的左部，联系艮 g。",
  灬: "四点底，联系火 h。",
  虍: "虎字头，记“虎” h。",
  黑: "黑 hēi，记 h。",
  余下: "余的下部，联系禾 h。",
  彳: "读 chì，ch → I。",
  亍: "读 chù，ch → I。",
  虫: "虫 chóng；ch 对应 I。",
  钅: "金字旁，记“金” j。",
  金: "金 jīn，记 j。",
  龹: "卷字头，记“卷” j。",
  匚: "框类部件，记“框” k。",
  冂: "框类部件，记“框” k。",
  凵: "框类部件，记“框” k。",
  囗: "大口框，记“框” k。",
  㠯: "归入框类部件，记 K。",
  耂: "老字头，记“老” l。",
  立: "立 lì，记 l。",
  龙: "龙 lóng，记 l。",
  朩: "木的变形，记 m。",
  "⺧": "无尾牛，记“牛” n。",
  牜: "牛字旁，记“牛” n。",
  日: "日月目同记 O，想象圆形。",
  月: "日月目同记 O，想象圆形。",
  目: "日月目同记 O，想象圆形。",
  礻: "礻衤同记 P（强记）。",
  衤: "礻衤同记 P（强记）。",
  犭: "反犬旁，记“犬” q。",
  求: "求 qiú，记 q。",
  具上: "具的上部，联系“且” q。",
  其上: "其的上部，记“其” q。",
  亻: "单人旁，记“人” r。",
  纟: "绞丝旁，记“丝” s。",
  厶: "联系“私” s。",
  龴: "和厶同组，记 S。",
  罒: "四字头，记“四” s。",
  田: "田 tián，记 t。",
  饣: "食字旁，sh 对应 U。",
  龵: "手的变形，sh 对应 U。",
  𠂇: "和手、十变形同组，记 U。",
  氺: "水的变形，sh 对应 U。",
  石: "石 shí，sh 对应 U。",
  "⺮": "竹字头，zh 对应 V。",
  豸: "读 zhì，zh 对应 V。",
  亠: "文字头，记“文” w。",
  夂: "与反文同组，记 W。",
  攵: "反文旁，记“文” w。",
  文: "文 wén，记 w。",
  忄: "竖心旁，记“心” x。",
  乂: "乂像 X。",
  "⺍": "兴字头，记“兴” x。",
  "⺌": "小的变形，记“小” x。",
  "⺗": "心的变形，记“心” x。",
  讠: "言字旁，记“言” y。",
  𧘇: "衣字底，记“衣” y。",
  "⺶": "羊的变形，记“羊” y。",
  "⺷": "无尾羊，记“羊” y。",
  羊: "羊 yáng，记 y。",
  "⻊": "足字旁，记“足” z。",
  廴: "建之旁，和走之底同组，记 Z。",
  辶: "走之底，记“走” z。",
};

export const KEY_MNEMONIC_SHORT: Readonly<Record<LowercaseLetter, string>> = {
  a: "横·鱼",
  b: "宝·病·包",
  c: "草字头",
  d: "点·水·刀",
  e: "耳·彐山",
  f: "扶·丰·缶",
  g: "艮鬼革骨",
  h: "火·虎·黑",
  i: "ch·彳虫",
  j: "金·卷头",
  k: "框类",
  l: "竖·老立龙",
  m: "木变形",
  n: "捺·牛旁",
  o: "日月目",
  p: "撇·礻衤",
  q: "犬·求具其",
  r: "单人旁",
  s: "丝·私·四",
  t: "田",
  u: "sh·食手石",
  v: "折·zh·竹",
  w: "文·反文",
  x: "心·小·乂",
  y: "言·衣·羊",
  z: "足·廴辶",
};

const SVG_GLYPH_MAP: Readonly<Record<string, SvgGlyphId>> = {
  "⺈": "rad-dao",
  "⺌": "rad-xiao",
  "⺍": "rad-xing",
  "⺗": "rad-xin",
  "⺧": "rad-niu",
  "⺮": "rad-zhu",
  "⺶": "rad-yang-1",
  "⺷": "rad-yang-2",
  "⻊": "rad-zu",
  㠯: "ext-a-yi",
  龴: "uro-si",
  龵: "uro-shou",
  龶: "uro-feng",
  龹: "uro-juan",
  𠂇: "ext-b-you",
  𧘇: "ext-b-yi",
  乛: "stroke-zhe",
  乀: "stroke-na",
};

const DESCRIPTIVE_ROOT_MAP: Readonly<
  Record<
    string,
    {
      readonly baseChar: string;
      readonly position: "上" | "下" | "左";
      readonly sampleChars: readonly string[];
    }
  >
> = {
  比左: { baseChar: "比", position: "左", sampleChars: ["比", "皆", "批"] },
  见下: { baseChar: "见", position: "下", sampleChars: ["见", "观", "现"] },
  寿上: { baseChar: "寿", position: "上", sampleChars: ["春", "泰", "奏"] },
  带上: { baseChar: "带", position: "上", sampleChars: ["带", "滞"] },
  既左: { baseChar: "既", position: "左", sampleChars: ["既", "即"] },
  余下: { baseChar: "余", position: "下", sampleChars: ["余", "除", "涂"] },
  具上: { baseChar: "具", position: "上", sampleChars: ["具", "真", "直"] },
  其上: { baseChar: "其", position: "上", sampleChars: ["其", "期", "基"] },
};

const SPOKEN_NAMES: Readonly<Record<string, string>> = {
  一: "横",
  丨: "竖",
  丿: "撇",
  丶: "点",
  乛: "折",
  乀: "捺",
  冖: "秃宝盖",
  宀: "宝盖头",
  丷: "倒八",
  疒: "病字旁",
  勹: "包字头",
  比左: "比的左部",
  艹: "草字头",
  廾: "弄字底",
  冫: "两点水",
  氵: "三点水",
  刂: "立刀旁",
  "⺈": "刀字头",
  阝: "耳刀旁",
  卩: "单耳旁",
  彐: "雪字底",
  见下: "见的下部",
  扌: "提手旁",
  龶: "丰字变形",
  寿上: "寿的上部",
  带上: "带的上部",
  既左: "既的左部",
  灬: "四点底",
  虍: "虎字头",
  余下: "余的下部",
  彳: "双人旁",
  亍: "彳亍的亍",
  钅: "金字旁",
  龹: "卷字头",
  匚: "三框栏",
  冂: "同字框",
  凵: "凶字框",
  囗: "大口框",
  㠯: "以字框",
  耂: "老字头",
  朩: "木字变形",
  "⺧": "无尾牛",
  牜: "牛字旁",
  礻: "示字旁",
  衤: "衣字旁",
  犭: "反犬旁",
  具上: "具的上部",
  其上: "其的上部",
  亻: "单人旁",
  纟: "绞丝旁",
  厶: "私字旁",
  龴: "矛字头",
  罒: "四字头",
  饣: "食字旁",
  龵: "手字变形",
  𠂇: "左手旁",
  氺: "水字变形",
  "⺮": "竹字头",
  豸: "豸字旁",
  亠: "文字头",
  夂: "折文旁",
  攵: "反文旁",
  忄: "竖心旁",
  乂: "叉字形",
  "⺍": "兴字头",
  "⺌": "小字头",
  "⺗": "心字底",
  讠: "言字旁",
  𧘇: "衣字底",
  "⺶": "羊字头",
  "⺷": "无尾羊",
  "⻊": "足字旁",
  廴: "建之旁",
  辶: "走之底",
};

const RARE_PRONUNCIATION_SPEECH: Readonly<Record<string, string>> = {
  彳: "双人旁，读赤",
  亍: "亍，读触",
  缶: "缶，读否",
  艮: "艮，读亘",
  豸: "豸，读志",
  聿: "聿，读玉",
  氐: "氐，读低",
  爿: "爿，读盘",
  耒: "耒，读垒",
  戋: "戋，读尖",
  夬: "夬，读怪",
  豕: "豕，读始",
  弋: "弋，读易",
  禺: "禺，读于",
  臾: "臾，读于",
  戊: "戊，读务",
  戌: "戌，读虚",
  戍: "戍，读树",
  冉: "冉，读染",
  壬: "壬，读人",
  夭: "夭，读腰",
  幺: "幺，读腰",
  廿: "廿，读念",
  丐: "丐，读盖",
  兀: "兀，读务",
  卞: "卞，读变",
  刁: "刁，读雕",
  歹: "歹，读呆",
  巳: "巳，读四",
  甫: "甫，读府",
  弗: "弗，读扶",
  臼: "臼，读旧",
  韭: "韭，读九",
  柬: "柬，读简",
  夷: "夷，读移",
  曳: "曳，读叶",
  尹: "尹，读引",
  禹: "禹，读雨",
  矢: "矢，读始",
  乍: "乍，读炸",
};

const RARE_SMALL_CHARS: ReadonlySet<string> = new Set([
  "凹",
  "卜",
  "匕",
  "卞",
  "丙",
  "匆",
  "册",
  "歹",
  "刁",
  "氐",
  "凡",
  "甫",
  "弗",
  "乏",
  "丐",
  "夬",
  "互",
  "斥",
  "臼",
  "韭",
  "戋",
  "柬",
  "吏",
  "耒",
  "卵",
  "皿",
  "么",
  "廿",
  "乃",
  "爿",
  "丘",
  "曲",
  "且",
  "乞",
  "冉",
  "壬",
  "刃",
  "巳",
  "肃",
  "屯",
  "勺",
  "戍",
  "豕",
  "氏",
  "矢",
  "爪",
  "舟",
  "丈",
  "乍",
  "瓦",
  "韦",
  "勿",
  "戊",
  "丸",
  "兀",
  "夕",
  "戌",
  "酉",
  "夭",
  "丫",
  "尤",
  "幺",
  "禺",
  "臾",
  "尹",
  "禹",
  "夷",
  "弋",
  "聿",
  "曳",
]);

function smallCharHint(key: LowercaseLetter): string {
  const compound: Partial<Record<LowercaseLetter, string>> = {
    i: "ch",
    u: "sh",
    v: "zh",
  };
  const sound = compound[key];
  return sound ? `读音 ${sound} → ${key.toUpperCase()}。` : `读音首字母 ${key}。`;
}

function buildGlyphSpec(root: string): RootGlyphSpec {
  const svgId = SVG_GLYPH_MAP[root];
  if (svgId) return { kind: "svg", svgId };
  const desc = DESCRIPTIVE_ROOT_MAP[root];
  if (desc) {
    return {
      kind: "descriptive",
      baseChar: desc.baseChar,
      position: desc.position,
      sampleChars: desc.sampleChars,
    };
  }
  return { kind: "text" };
}

function parseKind(raw: string): RootKind {
  if (raw === "stroke" || raw === "component" || raw === "small") return raw;
  throw new Error(`Invalid root kind in root-notes.json: ${raw}`);
}

export const SHAPE_ROOTS: readonly ShapeRootEntry[] = rawNotes.roots.map((entry) => {
  if (!isLowercaseLetter(entry.key)) {
    throw new Error(`Invalid root key in root-notes.json: ${entry.key}`);
  }
  const kind = parseKind(entry.kind);
  const key = entry.key;
  const spokenName = SPOKEN_NAMES[entry.root] ?? entry.root;
  const speechText = RARE_PRONUNCIATION_SPEECH[entry.root] ?? spokenName;
  const hint =
    kind === "stroke"
      ? `${entry.mnemonic}。`
      : kind === "component"
        ? (COMPONENT_HINTS[entry.root] ?? `${entry.mnemonic || key.toUpperCase()}。`)
        : smallCharHint(key);

  return {
    id: `${kind}:${key}:${entry.root}`,
    key,
    root: entry.root,
    kind,
    groupMnemonic: entry.mnemonic || KEY_MNEMONIC_SHORT[key],
    hint,
    spokenName,
    speechText,
    glyph: buildGlyphSpec(entry.root),
    ...(kind === "small" ? { isRareSmall: RARE_SMALL_CHARS.has(entry.root) } : {}),
  };
});

export const SHAPE_ROOT_BY_ID: ReadonlyMap<string, ShapeRootEntry> = new Map(
  SHAPE_ROOTS.map((r) => [r.id, r]),
);

export const SHAPE_ROOT_BY_TOKEN: ReadonlyMap<string, ShapeRootEntry> = new Map(
  SHAPE_ROOTS.map((r) => [r.root, r]),
);

function groupRootsByKey(
  roots: readonly ShapeRootEntry[],
): Readonly<Record<LowercaseLetter, readonly ShapeRootEntry[]>> {
  const grouped: Record<LowercaseLetter, ShapeRootEntry[]> = {
    a: [],
    b: [],
    c: [],
    d: [],
    e: [],
    f: [],
    g: [],
    h: [],
    i: [],
    j: [],
    k: [],
    l: [],
    m: [],
    n: [],
    o: [],
    p: [],
    q: [],
    r: [],
    s: [],
    t: [],
    u: [],
    v: [],
    w: [],
    x: [],
    y: [],
    z: [],
  };
  for (const root of roots) {
    grouped[root.key].push(root);
  }
  return grouped;
}

export const SHAPE_ROOTS_BY_KEY = groupRootsByKey(SHAPE_ROOTS);

const strokeByKeyMap: Partial<Record<LowercaseLetter, ShapeRootEntry>> = {};
for (const root of SHAPE_ROOTS) {
  if (root.kind === "stroke") strokeByKeyMap[root.key] = root;
}
export const STROKE_BY_KEY: Readonly<Partial<Record<LowercaseLetter, ShapeRootEntry>>> =
  strokeByKeyMap;

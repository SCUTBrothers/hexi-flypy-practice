import type { ShapeCourse, ShapeRuleId } from "../types";

type ShapeRuleDefinition = {
  readonly id: ShapeRuleId;
  readonly title: string;
  readonly detail: string;
  readonly examples: readonly string[];
};

export const SHAPE_RULES: readonly ShapeRuleDefinition[] = [
  {
    id: "first-last",
    title: "字取首末",
    detail: "取首末两个字根，取大优先，无字根再取笔画。",
    examples: ["明", "国", "闻", "春", "你", "挂"],
  },
  {
    id: "crossing",
    title: "相交不拆",
    detail: "被笔画穿过的字根不能整取，如中里的口、鹤里的冖、丰里的三。",
    examples: ["鹤", "中", "丰"],
  },
  {
    id: "insertion",
    title: "插隔不取",
    detail: "被插入或隔开的字根不能整取，如平里的干、木与办里的八。",
    examples: ["平", "木", "办"],
  },
  {
    id: "walking",
    title: "廴辶优先",
    detail: "作为全字部首先取 Z，如建、这；在字内则按常规顺序。",
    examples: ["这", "建", "进", "延"],
  },
  {
    id: "derived",
    title: "衍生小字",
    detail: "单独编码时分取附加笔画与原字，如禾取撇 P、木 M，玉取王 W、点 D。",
    examples: ["禾", "玉", "主", "天"],
  },
  {
    id: "single",
    title: "单笔画补码",
    detail: "重复同一笔画码补足两位，如一 AA、乙 VV。",
    examples: ["一", "乙"],
  },
];

export const SHAPE_RULE_MAP: Readonly<Record<ShapeRuleId, ShapeRuleDefinition>> = {
  "first-last": SHAPE_RULES[0],
  crossing: SHAPE_RULES[1],
  insertion: SHAPE_RULES[2],
  walking: SHAPE_RULES[3],
  derived: SHAPE_RULES[4],
  single: SHAPE_RULES[5],
};

type SpecialExplanation = {
  readonly code: string;
  readonly ruleId: ShapeRuleId;
  readonly reason: string;
};

export const SPECIAL_EXPLANATIONS: Readonly<Record<string, SpecialExplanation>> = {
  鹤: {
    code: "dn",
    ruleId: "crossing",
    reason: "冖与撇相交，首取点 D，末取鸟 N。",
  },
  中: {
    code: "ll",
    ruleId: "crossing",
    reason: "口被竖穿过，首末取竖（LL）；作字根时记 V。",
  },
  丰: {
    code: "al",
    ruleId: "crossing",
    reason: "竖穿过三横，不能取三 S；首末取横 A、竖 L。",
  },
  春: {
    code: "fo",
    ruleId: "first-last",
    reason: "首取寿上 F，末取日 O。",
  },
  国: {
    code: "ky",
    ruleId: "first-last",
    reason: "封口横已属于外框囗 K，末形取里面的玉 Y。",
  },
  明: {
    code: "oo",
    ruleId: "first-last",
    reason: "左日右月，日月目同记 O。",
  },
  闻: {
    code: "me",
    ruleId: "first-last",
    reason: "先外门 M，后内耳 E。",
  },
  平: {
    code: "au",
    ruleId: "insertion",
    reason: "干被插笔，不能整取；取横 A、十 U。",
  },
  木: {
    code: "un",
    ruleId: "insertion",
    reason: "左右两笔被隔开，不能合为八；取十 U、捺 N。",
  },
  办: {
    code: "ld",
    ruleId: "insertion",
    reason: "两边笔画被力隔开，取力 L、点 D。",
  },
  禾: {
    code: "pm",
    ruleId: "derived",
    reason: "木加一撇，按顺序取撇 P、木 M。",
  },
  玉: {
    code: "wd",
    ruleId: "derived",
    reason: "王加一点，取王 W、点 D。",
  },
  主: {
    code: "dw",
    ruleId: "derived",
    reason: "王上加点，取点 D、王 W。",
  },
  天: {
    code: "ad",
    ruleId: "derived",
    reason: "大上加横，取横 A、大 D。",
  },
  日: {
    code: "ka",
    ruleId: "first-last",
    reason: "独立拆囗 K、横 A；作为字根记 O。",
  },
  目: {
    code: "ka",
    ruleId: "first-last",
    reason: "外取囗 K，内末取横 A；作为字根记 O。",
  },
  这: {
    code: "zw",
    ruleId: "walking",
    reason: "辶作部首优先取 Z，末取文 W。",
  },
  建: {
    code: "zy",
    ruleId: "walking",
    reason: "廴作部首优先取 Z，末取聿 Y。",
  },
  忠: {
    code: "vx",
    ruleId: "first-last",
    reason: "中作字根取 V（zh），心取 X。",
  },
};

export const HARD_COMPONENT_ROOTS: ReadonlySet<string> = new Set([
  "鱼",
  "彐",
  "山",
  "扌",
  "龶",
  "寿上",
  "带上",
  "匚",
  "冂",
  "凵",
  "囗",
  "㠯",
  "日",
  "月",
  "目",
  "礻",
  "衤",
  "乂",
]);

export const UPPER_COMPONENT_KEYS: ReadonlySet<string> = new Set([
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "l",
  "m",
]);

export const LOWER_COMPONENT_KEYS: ReadonlySet<string> = new Set([
  "n",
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
]);

export const SHAPE_COURSES: readonly ShapeCourse[] = [
  {
    id: "shape-strokes",
    number: "01",
    label: "六画筑基",
    subtitle: "A L P D V N",
    description: "横 A、竖 L、撇 P、点 D、折 V、捺 N，建立无字根兜底反射。",
    mainMode: "root",
    modes: ["root", "char"],
    roundSize: 18,
    highlightKeys: "alpdvn",
  },
  {
    id: "shape-comp-hard",
    number: "02",
    label: "象形强记",
    subtitle: "18 强记部件",
    description: "攻克日月目 O、礻衤 P、框类 K、扌丰 F、鱼 A、彐山 E、乂 X 等非首音部件。",
    mainMode: "char",
    modes: ["root", "char"],
    roundSize: 20,
    highlightKeys: "aefkopx",
  },
  {
    id: "shape-comp-upper",
    number: "03",
    label: "偏旁部件·上",
    subtitle: "B–M · 35 部件",
    description: "熟悉宝盖、草字头、点水、耳刀、虎黑、金老立等高频偏旁（含 I=ch）。",
    mainMode: "char",
    modes: ["root", "char"],
    roundSize: 20,
    highlightKeys: "bcdefghijlm",
  },
  {
    id: "shape-comp-lower",
    number: "04",
    label: "偏旁部件·下",
    subtitle: "N–Z · 35 部件",
    description: "收齐牛犬人丝田、食手水石 U、竹豸 V、文心言羊、足廴辶全部部件。",
    mainMode: "char",
    modes: ["root", "char"],
    roundSize: 20,
    highlightKeys: "nqrstuvwxyz",
  },
  {
    id: "shape-small-iuv",
    number: "05",
    label: "翘舌小字",
    subtitle: "I(ch) U(sh) V(zh)",
    description: "专练 50 个 ch/sh/zh 声母小字字根，打通双拼声母到形码的直觉。",
    mainMode: "char",
    modes: ["root", "char"],
    roundSize: 20,
    highlightKeys: "iuv",
  },
  {
    id: "shape-small-all",
    number: "06",
    label: "全量小字",
    subtitle: "其余 187 小字",
    description: "覆盖全部其余 22 键小字（O 键无小字），可按高频或易错冷门小字分层训练。",
    mainMode: "char",
    modes: ["root", "char"],
    roundSize: 20,
    highlightKeys: "abcdefghjklmnpqrstwxyz",
  },
  {
    id: "shape-rules",
    number: "07",
    label: "规则与难字",
    subtitle: "6 规则 · 19 难字",
    description: "集中演练相交、插隔、廴辶优先、衍生小字及「作字根 vs 独立成字」反差。",
    mainMode: "char",
    modes: ["char"],
    roundSize: 20,
    highlightKeys: "",
  },
  {
    id: "shape-combo",
    number: "08",
    label: "音形四码",
    subtitle: "2音 + 2形 · 消歧",
    description: "连敲 4 键打通音到形肌肉切换，同音重码对照练出辅助码定字直觉。",
    mainMode: "combo",
    modes: ["combo"],
    roundSize: 20,
    highlightKeys: "",
  },
];

export const OFFICIAL_RULES_URL = "https://www.flypy.cc/help/#/gz";
export const OFFICIAL_SEARCH_URL = "http://react.xhup.club/search";

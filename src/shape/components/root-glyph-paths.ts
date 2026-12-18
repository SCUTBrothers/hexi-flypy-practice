import type { SvgGlyphId } from "../types";

type GlyphPathDef = {
  readonly viewBox: string;
  readonly paths: readonly string[];
};

export const ROOT_GLYPH_PATHS: Readonly<Record<SvgGlyphId, GlyphPathDef>> = {
  // ⺈ 刀字头 (U+2E88)
  "rad-dao": {
    viewBox: "0 0 24 24",
    paths: ["M10 4L6 11", "M8.5 8H17.5L13.5 16.5"],
  },
  // ⺌ 小字头 (U+2E8C)
  "rad-xiao": {
    viewBox: "0 0 24 24",
    paths: ["M12 4V16", "M6 8L8 13", "M18 8L15.5 13"],
  },
  // ⺍ 兴字头 (U+2E8D)
  "rad-xing": {
    viewBox: "0 0 24 24",
    paths: ["M5.5 7.5L7.5 12.5", "M11 6.5L12.5 12", "M19 7L15.5 14"],
  },
  // ⺗ 心字底 (U+2E97)
  "rad-xin": {
    viewBox: "0 0 24 24",
    paths: ["M12 4V18.5L9.5 16.5", "M6 10.5L4.5 15", "M16.5 9.5L18.5 13", "M19.5 12.5L21 15.5"],
  },
  // ⺧ 无尾牛 (U+2EA7)
  "rad-niu": {
    viewBox: "0 0 24 24",
    paths: ["M7.5 5.5L5.5 12", "M6.5 9.5H18.5", "M4.5 16.5H19.5", "M12.5 4V16.5"],
  },
  // ⺮ 竹字头 (U+2EAE)
  "rad-zhu": {
    viewBox: "0 0 24 24",
    paths: [
      "M7 4.5L4 11",
      "M6 8H11",
      "M8.5 8.5L9.5 13.5",
      "M15.5 4.5L12.5 11",
      "M14.5 8H20",
      "M17 8.5L18 13.5",
    ],
  },
  // ⺶ 羊字头 (U+2EB6)
  "rad-yang-1": {
    viewBox: "0 0 24 24",
    paths: [
      "M8 4L10 7.5",
      "M16.5 4L14.5 7.5",
      "M5.5 9H18.5",
      "M6.5 13.5H17.5",
      "M5 18H19",
      "M12 9V18L10.5 21",
    ],
  },
  // ⺷ 无尾羊 (U+2EB7)
  "rad-yang-2": {
    viewBox: "0 0 24 24",
    paths: [
      "M8 4L10 7.5",
      "M16.5 4L14.5 7.5",
      "M5.5 9.5H18.5",
      "M6.5 14H17.5",
      "M5 18.5H19",
      "M12 9.5V18.5",
    ],
  },
  // ⻊ 足字旁 (U+2ECA)
  "rad-zu": {
    viewBox: "0 0 24 24",
    paths: [
      "M7 4.5H16.5V10H7Z",
      "M11.5 10V18.5",
      "M11.5 14H16.5",
      "M7.5 12.5V19.5",
      "M5.5 20L17.5 17.5",
    ],
  },
  // 㠯 以字框 (U+382F)
  "ext-a-yi": {
    viewBox: "0 0 24 24",
    paths: ["M6.5 5H17.5V11H6.5", "M6.5 5V19H17.5V14.5", "M6.5 14.5H17.5"],
  },
  // 龴 矛字头 (U+9FB4)
  "uro-si": {
    viewBox: "0 0 24 24",
    paths: ["M6 7H17.5L11.5 13.5", "M8.5 12L14.5 16.5"],
  },
  // 龵 手字变形 (U+9FB5)
  "uro-shou": {
    viewBox: "0 0 24 24",
    paths: ["M16.5 4.5L7 7.5", "M6 11H18", "M4.5 15.5H19.5", "M12 6.5C12 13 11 17.5 7.5 20.5"],
  },
  // 龶 丰字变形 (U+9FB6)
  "uro-feng": {
    viewBox: "0 0 24 24",
    paths: ["M6 6.5H18", "M7 11.5H17", "M4.5 17H19.5", "M12 4V17"],
  },
  // 龹 卷字头 (U+9FB9)
  "uro-juan": {
    viewBox: "0 0 24 24",
    paths: [
      "M7.5 5.5L9.5 8.5",
      "M16.5 5.5L14.5 8.5",
      "M6 10.5H18",
      "M4.5 14.5H19.5",
      "M12 4.5C11.5 11.5 9 16.5 5 19.5",
      "M13.5 14.5C15.5 17 17.5 18.5 19.5 19.5",
    ],
  },
  // 𠂇 左手旁 (U+20087)
  "ext-b-you": {
    viewBox: "0 0 24 24",
    paths: ["M5 9.5H19", "M12.5 4.5C11.5 11 9 16 5 19.5"],
  },
  // 𧘇 衣字底 (U+27607)
  "ext-b-yi": {
    viewBox: "0 0 24 24",
    paths: [
      "M13 5C10.5 8.5 7.5 11.5 4.5 13.5",
      "M9.5 10.5V19L13.5 16.5",
      "M18 9L14 12.5",
      "M12 11C14.5 14.5 17 17 20 19",
    ],
  },
  // 乛 折 (U+4E5B)
  "stroke-zhe": {
    viewBox: "0 0 24 24",
    paths: ["M5 8.5H18.5L15.5 15.5"],
  },
  // 乀 捺 (U+4E40)
  "stroke-na": {
    viewBox: "0 0 24 24",
    paths: ["M6 6.5C10 11.5 14 15.5 19 17.5"],
  },
};

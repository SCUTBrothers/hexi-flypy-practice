import { describe, expect, test } from "vite-plus/test";
import { encode } from "../../data";
import { SHAPE_BANK, SHAPE_BANK_BY_CHAR } from "../data/bank";
import { charEntriesForCourse, rootsForCourse } from "../data/courses";
import { SHAPE_ROOTS, SHAPE_ROOTS_BY_KEY } from "../data/roots";
import { SHAPE_COURSES, SPECIAL_EXPLANATIONS } from "../data/rules";
import { findShapeRoot, normalizeRootToken } from "../explain";
import { ALPHABET } from "../types";

const GOLDEN_BENCHMARK: readonly { char: string; shape: string; first: string; last: string }[] = [
  { char: "鹤", shape: "dn", first: "丶", last: "鸟" },
  { char: "明", shape: "oo", first: "日", last: "月" },
  { char: "中", shape: "ll", first: "丨", last: "丨" },
  { char: "忠", shape: "vx", first: "中", last: "心" },
  { char: "丰", shape: "al", first: "一", last: "丨" },
  { char: "禾", shape: "pm", first: "丿", last: "木" },
  { char: "国", shape: "ky", first: "囗", last: "玉" },
  { char: "闻", shape: "me", first: "门", last: "耳" },
  { char: "春", shape: "fo", first: "寿上", last: "日" },
  { char: "爱", shape: "py", first: "丿", last: "又" },
  { char: "行", shape: "ii", first: "彳", last: "亍" },
  { char: "一", shape: "aa", first: "一", last: "一" },
  { char: "木", shape: "un", first: "十", last: "乀" },
  { char: "平", shape: "au", first: "一", last: "十" },
  { char: "回", shape: "kk", first: "囗", last: "口" },
  { char: "日", shape: "ka", first: "囗", last: "一" },
  { char: "目", shape: "ka", first: "囗", last: "一" },
  { char: "玉", shape: "wd", first: "王", last: "丶" },
  { char: "这", shape: "zw", first: "辶", last: "文" },
  { char: "建", shape: "zy", first: "廴", last: "聿" },
  { char: "天", shape: "ad", first: "一", last: "大" },
  { char: "你", shape: "rx", first: "亻", last: "小" },
  { char: "挂", shape: "ft", first: "扌", last: "土" },
  { char: "河", shape: "dk", first: "氵", last: "口" },
  { char: "办", shape: "ld", first: "力", last: "丶" },
  { char: "主", shape: "dw", first: "丶", last: "王" },
];

describe("shape root table & 8-course partition invariants", () => {
  test("contains all 331 roots (6 strokes + 88 components + 237 small) covering all 26 keys", () => {
    expect(SHAPE_ROOTS).toHaveLength(331);
    expect(SHAPE_ROOTS.filter((r) => r.kind === "stroke")).toHaveLength(6);
    expect(SHAPE_ROOTS.filter((r) => r.kind === "component")).toHaveLength(88);
    expect(SHAPE_ROOTS.filter((r) => r.kind === "small")).toHaveLength(237);

    const uniqueTokens = new Set(SHAPE_ROOTS.map((r) => r.root));
    expect(uniqueTokens.size).toBe(331);

    for (const key of ALPHABET) {
      expect(SHAPE_ROOTS_BY_KEY[key].length).toBeGreaterThan(0);
    }
    expect(SHAPE_ROOTS_BY_KEY.o.filter((r) => r.kind === "small")).toHaveLength(0);
    expect(SHAPE_ROOTS_BY_KEY.o.map((r) => r.root)).toEqual(["日", "月", "目"]);
  });

  test("courses 01-06 partition all 331 roots with zero overlap and zero omission", () => {
    expect(SHAPE_COURSES).toHaveLength(8);
    const rootCourses = SHAPE_COURSES.slice(0, 6);
    const counts = rootCourses.map((c) => rootsForCourse(c.id).length);
    expect(counts).toEqual([6, 18, 35, 35, 50, 187]);

    const seen = new Set<string>();
    for (const course of rootCourses) {
      for (const root of rootsForCourse(course.id)) {
        expect(seen.has(root.id), `duplicate root ${root.id}`).toBe(false);
        seen.add(root.id);
      }
    }
    expect(seen.size).toBe(331);

    const commonSmall = rootsForCourse("shape-small-all", "common");
    const rareSmall = rootsForCourse("shape-small-all", "rare");
    expect(commonSmall.length).toBeGreaterThan(80);
    expect(rareSmall.length).toBeGreaterThan(30);
    expect(commonSmall.length + rareSmall.length).toBe(187);
  });

  test("all 18 risky Unicode roots use inline SVG and all 8 descriptive roots use descriptive spec", () => {
    const svgRoots = SHAPE_ROOTS.filter((r) => r.glyph.kind === "svg");
    const descRoots = SHAPE_ROOTS.filter((r) => r.glyph.kind === "descriptive");
    expect(svgRoots).toHaveLength(18);
    expect(descRoots).toHaveLength(8);
    expect(svgRoots.map((r) => r.root)).toContain("𠂇");
    expect(svgRoots.map((r) => r.root)).toContain("𧘇");
    expect(svgRoots.map((r) => r.root)).toContain("乛");
    expect(svgRoots.map((r) => r.root)).toContain("乀");
  });
});

describe("offline verified shape bank zero-hallucination invariants", () => {
  test("every entry closes under 331 roots, preserves decomposition order, and matches encode(pinyin)", () => {
    expect(SHAPE_BANK.length).toBeGreaterThanOrEqual(500);
    const chars = new Set<string>();

    for (const entry of SHAPE_BANK) {
      expect(Array.from(entry.character)).toHaveLength(1);
      expect(chars.has(entry.character)).toBe(false);
      chars.add(entry.character);

      const first = findShapeRoot(entry.firstRoot);
      const last = findShapeRoot(entry.lastRoot);
      expect(first, `missing first root for ${entry.character}: ${entry.firstRoot}`).toBeDefined();
      expect(last, `missing last root for ${entry.character}: ${entry.lastRoot}`).toBeDefined();
      expect(first?.key, `first key mismatch for ${entry.character}`).toBe(entry.firstKey);
      expect(last?.key, `last key mismatch for ${entry.character}`).toBe(entry.lastKey);

      const shapeCode = entry.firstKey + entry.lastKey;
      expect(entry.codes.length).toBeGreaterThan(0);
      for (const code of entry.codes) {
        expect(code.shapeCode).toBe(shapeCode);
        expect(code.fullCode).toBe(code.soundCode + shapeCode);
        if (code.pinyin) {
          expect(encode(code.pinyin), `pinyin mismatch for ${entry.character}:${code.pinyin}`).toBe(
            code.soundCode,
          );
        }
      }

      const normDecomp = entry.decomposition.map((t) => normalizeRootToken(t).root);
      if (entry.ruleId === "walking") {
        expect(entry.firstKey).toBe("z");
        expect(["辶", "廴"]).toContain(first?.root);
      } else {
        expect(normDecomp[0], `decomp start mismatch for ${entry.character}`).toBe(first?.root);
        expect(normDecomp.at(-1), `decomp end mismatch for ${entry.character}`).toBe(last?.root);
      }
    }
  });

  test("all 26 golden benchmark chars and 19 special explanations match exactly", () => {
    for (const item of GOLDEN_BENCHMARK) {
      const entry = SHAPE_BANK_BY_CHAR.get(item.char);
      expect(entry, `missing golden char ${item.char}`).toBeDefined();
      expect(entry!.firstKey + entry!.lastKey).toBe(item.shape);
      expect(normalizeRootToken(entry!.firstRoot).root).toBe(item.first);
      expect(normalizeRootToken(entry!.lastRoot).root).toBe(item.last);
    }

    for (const [char, special] of Object.entries(SPECIAL_EXPLANATIONS)) {
      const entry = SHAPE_BANK_BY_CHAR.get(char);
      expect(entry, `missing special char ${char}`).toBeDefined();
      expect(entry!.firstKey + entry!.lastKey).toBe(special.code);
    }
  });

  test("every key a-z has >= 10 entries for both firstKey and lastKey, and all courses have >= 20 char entries", () => {
    for (const key of ALPHABET) {
      const firstCount = SHAPE_BANK.filter((e) => e.firstKey === key).length;
      const lastCount = SHAPE_BANK.filter((e) => e.lastKey === key).length;
      expect(firstCount, `low firstKey count for ${key}`).toBeGreaterThanOrEqual(10);
      expect(lastCount, `low lastKey count for ${key}`).toBeGreaterThanOrEqual(10);
    }

    for (const course of SHAPE_COURSES) {
      if (course.modes.includes("char")) {
        expect(
          charEntriesForCourse(course.id).length,
          `course ${course.id} pool too small`,
        ).toBeGreaterThanOrEqual(20);
      }
    }
  });
});

import { describe, expect, test } from "vite-plus/test";
import { SHAPE_BANK_BY_CHAR } from "../data/bank";
import {
  buildShapeExplanation,
  explainShapeRoot,
  extractHanCharacters,
  findShapeRoot,
  normalizeRootToken,
  searchShapeRootKeys,
} from "../explain";

describe("shape explanation & lookup utilities", () => {
  test("normalizes aliases, pronunciation suffixes, and traditional variants", () => {
    expect(normalizeRootToken("ㄟ")).toEqual({ root: "乀" });
    expect(normalizeRootToken("㇏")).toEqual({ root: "乀" });
    expect(normalizeRootToken("鳥")).toEqual({ root: "鸟" });
    expect(normalizeRootToken("即左")).toEqual({ root: "既左" });
    expect(normalizeRootToken("彳chì")).toEqual({ root: "彳", reading: "chì" });
    expect(normalizeRootToken("聿yù")).toEqual({ root: "聿", reading: "yù" });

    expect(findShapeRoot("彳chì")?.key).toBe("i");
    expect(findShapeRoot("𠂇")?.key).toBe("u");
    expect(findShapeRoot("𧘇")?.key).toBe("y");
  });

  test("builds accurate two-stage explanations and dual-role contrast warnings", () => {
    const he = buildShapeExplanation(SHAPE_BANK_BY_CHAR.get("鹤")!);
    expect(he.selectionReason).toContain("冖与撇相交");
    expect(he.first.key).toBe("d");
    expect(he.last.key).toBe("n");
    expect(he.dualRoleWarning).toBeUndefined();

    const zhong = buildShapeExplanation(SHAPE_BANK_BY_CHAR.get("中")!);
    expect(zhong.selectionReason).toContain("口被竖穿过");
    expect(zhong.sameFirstLast).toBe(true);
    expect(zhong.dualRoleWarning?.asRootKey).toBe("v");
    expect(zhong.dualRoleWarning?.asStandaloneCode).toBe("LL");

    const ri = buildShapeExplanation(SHAPE_BANK_BY_CHAR.get("日")!);
    expect(ri.dualRoleWarning?.asRootKey).toBe("o");
    expect(ri.dualRoleWarning?.asStandaloneCode).toBe("KA");

    const yi = buildShapeExplanation(SHAPE_BANK_BY_CHAR.get("一")!);
    expect(yi.selectionReason).toContain("单笔画字");
    expect(yi.dualRoleWarning).toBeUndefined();
  });

  test("flags unknown roots and key conflicts explicitly", () => {
    const unknown = explainShapeRoot("未知根", "x");
    expect(unknown.conflict).toBe(false);
    expect(unknown.reason).toContain("未收录");

    const conflict = explainShapeRoot("日", "k");
    expect(conflict.conflict).toBe(true);
    expect(conflict.reason).toContain("字根表记 O");
  });

  test("single-letter search jumps directly to that key and keyword search matches mnemonics", () => {
    expect(searchShapeRootKeys("o")).toEqual(["o"]);
    expect(searchShapeRootKeys("O")).toEqual(["o"]);
    expect(searchShapeRootKeys("宝盖")).toEqual(["b"]);
    expect(searchShapeRootKeys("反犬")).toEqual(["q"]);
    expect(searchShapeRootKeys("")).toHaveLength(26);
  });

  test("extracts Han characters safely including surrogate pairs and respects limit", () => {
    const res = extractHanCharacters("鹤，明！𠂇中 123", 40);
    expect(res.chars).toEqual(["鹤", "明", "𠂇", "中"]);
    expect(res.ignoredCount).toBe(5);
    expect(res.truncated).toBe(false);

    const capped = extractHanCharacters("鹤明中忠丰", 3);
    expect(capped.chars).toEqual(["鹤", "明", "中"]);
    expect(capped.truncated).toBe(true);
  });
});

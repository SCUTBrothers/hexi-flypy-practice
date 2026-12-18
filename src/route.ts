import type { Page } from "./practice";
import type { LowercaseLetter, ShapePage } from "./shape/types";
import { isLowercaseLetter } from "./shape/types";

type AppRoute =
  | { readonly track: "pinyin"; readonly page: Page }
  | {
      readonly track: "shape";
      readonly page: ShapePage;
      readonly groupId?: string;
      readonly layoutKey?: LowercaseLetter;
    };

const PINYIN_PAGES = new Set<string>([
  "practice",
  "rows",
  "shadow",
  "articles",
  "random",
  "mistakes",
  "layout",
]);

const SHAPE_PAGES = new Set<string>(["practice", "random", "mistakes", "layout"]);

function isPinyinPage(value: string): value is Page {
  return PINYIN_PAGES.has(value);
}

function isShapePage(value: string): value is ShapePage {
  return SHAPE_PAGES.has(value);
}

export function parseHashRoute(hash: string): AppRoute {
  const clean = hash.replace(/^#/, "").trim();
  if (!clean) return { track: "pinyin", page: "practice" };

  if (clean === "shape" || clean.startsWith("shape/")) {
    const [, rawPage = "practice", rawParam] = clean.split("/");
    const page: ShapePage = isShapePage(rawPage) ? rawPage : "practice";
    if (page === "practice" && rawParam) {
      return { track: "shape", page, groupId: rawParam };
    }
    if (page === "layout" && rawParam && isLowercaseLetter(rawParam.toLowerCase())) {
      return { track: "shape", page, layoutKey: rawParam.toLowerCase() as LowercaseLetter };
    }
    return { track: "shape", page };
  }

  if (isPinyinPage(clean)) {
    return { track: "pinyin", page: clean };
  }
  return { track: "pinyin", page: "practice" };
}

export function serializeHashRoute(route: AppRoute): string {
  if (route.track === "pinyin") return `#${route.page}`;
  if (route.page === "practice" && route.groupId) {
    return `#shape/practice/${route.groupId}`;
  }
  if (route.page === "layout" && route.layoutKey) {
    return `#shape/layout/${route.layoutKey}`;
  }
  return `#shape/${route.page}`;
}

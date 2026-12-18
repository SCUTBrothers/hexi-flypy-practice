import { Badge } from "@/components/reui/badge";
import { findShapeRoot } from "../explain";
import type { ShapeRootEntry } from "../types";
import { ROOT_GLYPH_PATHS } from "./root-glyph-paths";

type RootGlyphSize = "key" | "chip" | "hero";

type RootGlyphProps = {
  readonly entry?: ShapeRootEntry;
  readonly raw?: string;
  readonly size?: RootGlyphSize;
  readonly className?: string;
  readonly decorative?: boolean;
};

export function RootGlyph({
  entry,
  raw,
  size = "chip",
  className = "",
  decorative = false,
}: RootGlyphProps) {
  const resolved = entry ?? (raw ? findShapeRoot(raw) : undefined);
  const label = resolved?.spokenName ?? raw ?? "";
  const unicode = resolved?.root ?? raw ?? "";

  if (!resolved) {
    return (
      <span
        className={`shape-glyph shape-glyph-${size} ${className}`.trim()}
        lang="zh-CN"
        data-unicode={unicode}
      >
        {unicode}
      </span>
    );
  }

  switch (resolved.glyph.kind) {
    case "svg": {
      const def = ROOT_GLYPH_PATHS[resolved.glyph.svgId];
      return (
        <span
          className={`shape-glyph shape-glyph-svg shape-glyph-${size} ${className}`.trim()}
          data-unicode={unicode}
        >
          <svg
            viewBox={def.viewBox}
            fill="none"
            stroke="currentColor"
            strokeWidth={size === "key" ? 2.1 : 1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {def.paths.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          {!decorative && <span className="sr-only">{label}</span>}
        </span>
      );
    }

    case "descriptive": {
      const { baseChar, position, sampleChars } = resolved.glyph;
      if (size === "hero") {
        return (
          <span
            className={`shape-descriptor-hero ${className}`.trim()}
            lang="zh-CN"
            data-unicode={unicode}
          >
            <span className="shape-descriptor-main">
              <span className="shape-descriptor-host">{baseChar}</span>
              <Badge variant="primary-light">{position}部</Badge>
            </span>
            <span className="shape-descriptor-sub">
              {resolved.root} · 如「{sampleChars.join("、")}」
            </span>
          </span>
        );
      }
      if (size === "key") {
        return (
          <span
            className={`shape-descriptor-key ${className}`.trim()}
            lang="zh-CN"
            data-unicode={unicode}
          >
            {resolved.root}
          </span>
        );
      }
      return (
        <span
          className={`shape-descriptor-chip ${className}`.trim()}
          lang="zh-CN"
          data-unicode={unicode}
        >
          <span>{baseChar}</span>
          <span className="shape-descriptor-pos">{position}</span>
        </span>
      );
    }

    case "text":
      return (
        <span
          className={`shape-glyph shape-glyph-${size} ${className}`.trim()}
          lang="zh-CN"
          data-unicode={unicode}
        >
          {unicode}
        </span>
      );
  }
}

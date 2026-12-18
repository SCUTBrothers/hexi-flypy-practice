import { useState } from "react";
import { Button } from "@ui-sdk/react/button";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { KEY_MNEMONIC_SHORT, SHAPE_ROOTS_BY_KEY, STROKE_BY_KEY } from "../data/roots";
import type { KeyboardLayer, LowercaseLetter } from "../types";
import { RootGlyph } from "./RootGlyph";

const ROWS: readonly (readonly LowercaseLetter[])[] = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["z", "x", "c", "v", "b", "n", "m"],
];

const COMPOUND_HINT: Partial<Record<LowercaseLetter, string>> = {
  i: "ch",
  u: "sh",
  v: "zh",
};

type ShapeKeyboardProps = {
  readonly layer: KeyboardLayer;
  readonly onLayerChange: (layer: KeyboardLayer) => void;
  readonly selectedKeys?: string;
  readonly matchedKeys?: readonly LowercaseLetter[];
  readonly activeKey?: LowercaseLetter | "";
  readonly secondaryKey?: LowercaseLetter | "";
  readonly pressed?: { readonly key: string; readonly wrong: boolean };
  readonly onKey: (key: LowercaseLetter) => void;
};

function keyAccessibleLabel(key: LowercaseLetter): string {
  const roots = SHAPE_ROOTS_BY_KEY[key];
  const stroke = STROKE_BY_KEY[key];
  const components = roots.filter((r) => r.kind === "component").map((r) => r.spokenName);
  const smallCount = roots.filter((r) => r.kind === "small").length;
  const parts: string[] = [`形码 ${key.toUpperCase()} 键`];
  if (stroke) parts.push(`笔画 ${stroke.spokenName}`);
  if (components.length) parts.push(`部件 ${components.join("、")}`);
  parts.push(smallCount > 0 ? `小字 ${smallCount} 个` : "无小字");
  return parts.join("，");
}

export function ShapeKeyboard({
  layer,
  onLayerChange,
  selectedKeys = "",
  matchedKeys,
  activeKey = "",
  secondaryKey = "",
  pressed,
  onKey,
}: ShapeKeyboardProps) {
  const [hoveredKey, setHoveredKey] = useState<LowercaseLetter | null>(null);
  const inspectedKey: LowercaseLetter =
    hoveredKey ??
    (activeKey || undefined) ??
    (matchedKeys && matchedKeys.length === 1 ? matchedKeys[0] : "a");

  const inspectedRoots = SHAPE_ROOTS_BY_KEY[inspectedKey];
  const inspectedStroke = STROKE_BY_KEY[inspectedKey];
  const inspectedComponents = inspectedRoots.filter((r) => r.kind === "component");
  const inspectedSmall = inspectedRoots.filter((r) => r.kind === "small");
  const matchSet = matchedKeys ? new Set(matchedKeys) : null;

  return (
    <div className="shape-keyboard-shell" lang="zh-CN">
      <div className="shape-keyboard-toolbar">
        <SegmentedControl
          aria-label="形码键位图视图"
          value={layer}
          onValueChange={(value) => {
            if (value === "components" || value === "mnemonics" || value === "small") {
              onLayerChange(value);
            }
          }}
          className="choice"
        >
          <SegmentedControlItem value="components">核心部件</SegmentedControlItem>
          <SegmentedControlItem value="mnemonics">笔画口诀</SegmentedControlItem>
          <SegmentedControlItem value="small">小字代表</SegmentedControlItem>
        </SegmentedControl>
      </div>

      <div
        className="keyboard shape-keyboard"
        role="group"
        aria-label="小鹤形码键位图"
        onMouseLeave={() => setHoveredKey(null)}
      >
        {ROWS.map((row) => (
          <div key={row.join("")} className="keyboard-row">
            {row.map((k) => {
              const roots = SHAPE_ROOTS_BY_KEY[k];
              const stroke = STROKE_BY_KEY[k];
              const components = roots.filter((r) => r.kind === "component");
              const singleGlyphComponents = components.filter(
                (r) => r.glyph.kind !== "descriptive",
              );
              const visibleComponents = (
                singleGlyphComponents.length ? singleGlyphComponents : components
              ).slice(0, 3);
              const hiddenComponentCount = components.length - visibleComponents.length;
              const smalls = roots.filter((r) => r.kind === "small");
              const dimmed = matchSet !== null && !matchSet.has(k);
              const isPrimaryActive = activeKey === k;
              const isSecondaryActive = !isPrimaryActive && secondaryKey === k;
              const isSelected =
                selectedKeys.includes(k) ||
                (matchSet !== null && matchSet.size < 26 && matchSet.has(k));

              return (
                <Button
                  key={k}
                  className="keycap shape-keycap"
                  data-selected={isSelected || undefined}
                  data-active={
                    isPrimaryActive ? "primary" : isSecondaryActive ? "secondary" : undefined
                  }
                  data-dimmed={dimmed || undefined}
                  data-press={pressed?.key === k ? (pressed.wrong ? "wrong" : "hit") : undefined}
                  onMouseEnter={() => setHoveredKey(k)}
                  onFocus={() => setHoveredKey(k)}
                  onClick={() => onKey(k)}
                  aria-label={keyAccessibleLabel(k)}
                >
                  <span className="shape-key-top">
                    <span className="key-letter">{k.toUpperCase()}</span>
                    {layer === "small" && COMPOUND_HINT[k] ? (
                      <span className="shape-key-badge">{COMPOUND_HINT[k]}</span>
                    ) : stroke ? (
                      <span className="shape-key-badge shape-key-stroke">
                        <RootGlyph entry={stroke} size="key" decorative />
                      </span>
                    ) : null}
                  </span>

                  <span className="shape-key-body">
                    {layer === "components" && (
                      <>
                        {visibleComponents.map((entry) => (
                          <RootGlyph key={entry.id} entry={entry} size="key" decorative />
                        ))}
                        {hiddenComponentCount > 0 && (
                          <span className="shape-key-more">+{hiddenComponentCount}</span>
                        )}
                      </>
                    )}

                    {layer === "mnemonics" && (
                      <span className="shape-key-mnemonic">{KEY_MNEMONIC_SHORT[k]}</span>
                    )}

                    {layer === "small" &&
                      (smalls.length > 0 ? (
                        <>
                          <span className="shape-key-smalls">
                            {smalls
                              .slice(0, 2)
                              .map((s) => s.root)
                              .join("")}
                          </span>
                          {smalls.length > 2 && (
                            <span className="shape-key-more">+{smalls.length - 2}</span>
                          )}
                        </>
                      ) : (
                        <span className="shape-key-empty">无小字</span>
                      ))}
                  </span>
                </Button>
              );
            })}
          </div>
        ))}

        <div className="shape-inspector-bar" aria-live="polite">
          <div className="shape-inspector-row">
            <kbd>{inspectedKey.toUpperCase()}</kbd>
            {inspectedStroke && (
              <span className="shape-inspector-stroke">
                <span className="shape-inspector-label">笔画</span>
                <span className="shape-inspector-item" title={inspectedStroke.hint}>
                  <RootGlyph entry={inspectedStroke} size="chip" decorative />
                  <span className="shape-inspector-name">{inspectedStroke.spokenName}</span>
                </span>
              </span>
            )}
            <span className="shape-inspector-comps">
              <span className="shape-inspector-label">部件（{inspectedComponents.length}）</span>
              {inspectedComponents.map((entry) => (
                <span
                  key={entry.id}
                  className="shape-inspector-item"
                  title={`${entry.spokenName} · ${entry.hint}`}
                >
                  <RootGlyph entry={entry} size="chip" decorative />
                </span>
              ))}
            </span>
          </div>

          <div className="shape-inspector-row">
            <span className="shape-inspector-label">
              {inspectedSmall.length > 0 ? `小字（${inspectedSmall.length}）` : "小字"}
            </span>
            {inspectedSmall.length > 0 ? (
              <span className="shape-inspector-smalls">
                {inspectedSmall.map((entry) => (
                  <span
                    key={entry.id}
                    className="shape-inspector-small"
                    data-rare={entry.isRareSmall || undefined}
                    title={entry.speechText}
                  >
                    {entry.root}
                  </span>
                ))}
              </span>
            ) : (
              <span className="shape-inspector-meta">无小字（日月目专用）</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

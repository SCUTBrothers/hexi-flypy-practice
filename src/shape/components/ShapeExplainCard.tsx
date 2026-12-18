import { useState } from "react";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { Frame, FramePanel } from "@/components/reui/frame";
import { buildShapeExplanation, normalizeRootToken } from "../explain";
import type { ShapeCharEntry, ShapeItem, ShapeReview } from "../types";
import { RootGlyph } from "./RootGlyph";

type ShapeDecompChainProps = {
  readonly entry: ShapeCharEntry;
  readonly showKeys: boolean;
  readonly activeIndex?: number;
};

export function ShapeDecompChain({ entry, showKeys, activeIndex }: ShapeDecompChainProps) {
  if (!entry.decomposition.length) {
    return (
      <div className="shape-decomp-chain" lang="zh-CN">
        <Badge variant="info-light">本地词典</Badge>
        <span className="text-xs text-muted-foreground">
          仅含音形编码，无逐根拆分过程
          {showKeys
            ? `（首 ${entry.firstKey.toUpperCase()} · 末 ${entry.lastKey.toUpperCase()}）`
            : ""}
        </span>
      </div>
    );
  }

  const lastIndex = entry.decomposition.length - 1;
  return (
    <div className="shape-decomp-chain" role="group" lang="zh-CN" aria-label="拆字字根顺序">
      {entry.decomposition.map((token, idx) => {
        const clean = normalizeRootToken(token).root;
        const isFirst = idx === 0;
        const isLast = idx === lastIndex;
        const isSingle = entry.decomposition.length === 1;
        const stepMatch = activeIndex === 0 ? isFirst : activeIndex === 1 ? isLast : false;

        return (
          <span key={`${token}-${idx}`} className="shape-decomp-step">
            {idx > 0 && (
              <span className="shape-decomp-arrow" aria-hidden="true">
                →
              </span>
            )}
            {isFirst || isLast ? (
              <span
                className="shape-root-pill"
                data-role={isSingle ? "first" : isFirst ? "first" : "last"}
                data-current={stepMatch || undefined}
              >
                <span className="shape-root-tag">{isSingle ? "首末" : isFirst ? "首" : "末"}</span>
                <RootGlyph raw={clean} size="chip" />
                {showKeys && (
                  <kbd className="shape-root-key">
                    {(isFirst ? entry.firstKey : entry.lastKey).toUpperCase()}
                  </kbd>
                )}
              </span>
            ) : (
              <span className="shape-root-mid">
                <RootGlyph raw={clean} size="chip" />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

type ShapeExplainPanelProps = {
  readonly item: ShapeItem;
  readonly showKeys: boolean;
  readonly showMnemonics: boolean;
  readonly activeShapeStep?: number;
};

export function ShapeExplainPanel({
  item,
  showKeys,
  showMnemonics,
  activeShapeStep,
}: ShapeExplainPanelProps) {
  if (item.mode === "root") {
    const r = item.rootEntry;
    const maskedHint = showKeys ? r.hint : r.hint.replace(/[A-Za-z]/g, "?");
    return (
      <Frame spacing="sm" className="shape-explain-frame">
        <FramePanel className="flex flex-col gap-2 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {r.kind === "stroke" ? "六大笔画" : r.kind === "component" ? "部件字根" : "小字字根"}
            </Badge>
            <span className="text-sm font-medium">{r.spokenName}</span>
            {showKeys && <kbd>{r.key.toUpperCase()}</kbd>}
          </div>
          {showMnemonics && <p className="text-sm text-muted-foreground">{maskedHint}</p>}
        </FramePanel>
      </Frame>
    );
  }

  const info = buildShapeExplanation(item.entry);
  const selectionText = showKeys
    ? info.selectionReason
    : info.selectionReason.replace(/\b[A-Z]{1,2}\b/g, "?");

  return (
    <Frame spacing="sm" className="shape-explain-frame">
      <FramePanel className="flex flex-col gap-3 text-left">
        <ShapeDecompChain entry={item.entry} showKeys={showKeys} activeIndex={activeShapeStep} />

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">{info.ruleTitle}</Badge>
          <span>{selectionText}</span>
        </div>

        {showMnemonics && item.entry.tier !== "dict" && (
          <div className="shape-mnemonic-row">
            <div className="shape-mnemonic-item">
              <span className="shape-mnemonic-root">
                <RootGlyph raw={info.first.normalizedRoot} size="chip" />
                {showKeys && <kbd>{info.first.key.toUpperCase()}</kbd>}
              </span>
              <span className="text-xs text-muted-foreground">
                {showKeys ? info.first.reason : info.first.reason.replace(/[A-Za-z]/g, "?")}
              </span>
            </div>
            {!info.sameFirstLast && (
              <div className="shape-mnemonic-item">
                <span className="shape-mnemonic-root">
                  <RootGlyph raw={info.last.normalizedRoot} size="chip" />
                  {showKeys && <kbd>{info.last.key.toUpperCase()}</kbd>}
                </span>
                <span className="text-xs text-muted-foreground">
                  {showKeys ? info.last.reason : info.last.reason.replace(/[A-Za-z]/g, "?")}
                </span>
              </div>
            )}
          </div>
        )}

        {info.dualRoleWarning && (
          <Alert variant="warning" role="status">
            <AlertTitle>作字根 vs 独立成字</AlertTitle>
            <AlertDescription>
              「{info.dualRoleWarning.char}」
              {showKeys
                ? `作为字根时记 ${info.dualRoleWarning.asRootKey.toUpperCase()}；独立成字时仍拆取首末（${info.dualRoleWarning.asStandaloneCode}）。`
                : "作为字根时用字根键；独立成字时仍按首末规则拆分。"}
            </AlertDescription>
          </Alert>
        )}
      </FramePanel>
    </Frame>
  );
}

export function ShapeReviewBar({ review }: { readonly review: ShapeReview }) {
  const [open, setOpen] = useState(false);
  const { item, matchedCode, usedVariant } = review;

  if (item.mode === "root") {
    return (
      <div className="answer-review shape-review-bar" lang="zh-CN">
        <span className="mt-review-label">上一题</span>
        <strong className="inline-flex items-center gap-1">
          <RootGlyph entry={item.rootEntry} size="chip" />
        </strong>
        <kbd>{item.answer.toUpperCase()}</kbd>
        <span className="hidden sm:inline">{item.rootEntry.hint}</span>
      </div>
    );
  }

  const info = buildShapeExplanation(item.entry);
  const shapeUpper = (item.entry.firstKey + item.entry.lastKey).toUpperCase();
  const displayCode =
    item.mode === "combo"
      ? `${item.soundCode.toUpperCase()} · ${matchedCode.slice(2).toUpperCase()}`
      : matchedCode.toUpperCase().split("").join(" + ");

  return (
    <div className="shape-review-wrap" lang="zh-CN">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="answer-review shape-review-bar">
          <span className="mt-review-label">上一题</span>
          <strong>{item.entry.character}</strong>
          <kbd>{displayCode}</kbd>
          {item.mode === "combo" && (
            <span className="mt-review-py">
              Rime {item.soundCode}/{matchedCode.slice(2)}
            </span>
          )}
          {item.entry.tier !== "dict" && (
            <span className="hidden md:inline-flex items-center gap-1">
              <RootGlyph raw={info.first.normalizedRoot} size="chip" decorative />
              <span>·</span>
              <RootGlyph raw={info.last.normalizedRoot} size="chip" decorative />
            </span>
          )}
          {usedVariant && (
            <Badge variant="info-light">
              词典容错 {matchedCode.slice(-2).toUpperCase()} · 标准 {shapeUpper}
            </Badge>
          )}
          {info.dualRoleWarning && (
            <Badge variant="warning-light">{info.dualRoleWarning.summary}</Badge>
          )}
          <CollapsibleTrigger className="shape-review-toggle">
            {open ? "收起上一题拆解" : "展开上一题拆解"}
          </CollapsibleTrigger>
        </div>
        <CollapsiblePanel className="mt-2">
          <ShapeExplainPanel item={item} showKeys showMnemonics />
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}

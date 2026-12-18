import { Button } from "@ui-sdk/react/button";
import { Frame, FramePanel } from "@/components/reui/frame";
import type { ShapePracticeMode } from "../types";
import { RootGlyph } from "./RootGlyph";

type ShapeRandomPageProps = {
  readonly onStart: (mode: ShapePracticeMode) => void;
};

const MODES: readonly {
  readonly mode: ShapePracticeMode;
  readonly art: string;
  readonly isRootGlyph?: boolean;
  readonly keys: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly cta: string;
}[] = [
  {
    mode: "char",
    art: "鹤",
    keys: "D N",
    eyebrow: "首末拆码 · 薄弱键加权",
    title: "随机拆码",
    description: "从离线核验常用字中随机抽题，自动加权你最常错的首末形码键位。",
    cta: "开始随机拆码 · 30 题",
  },
  {
    mode: "root",
    art: "⺮",
    isRootGlyph: true,
    keys: "V",
    eyebrow: "331 全量字根",
    title: "随机字根",
    description: "打乱 6 笔画、88 部件与 237 小字，检验单键条件反射，弱键优先出现。",
    cta: "开始随机字根 · 30 题",
  },
  {
    mode: "combo",
    art: "忠",
    keys: "V S · V X",
    eyebrow: "同音重码消歧",
    title: "随机音形",
    description: "连续敲击 4 键（2 键双拼 + 2 键形码），用同音重码组打通音到形切换。",
    cta: "开始音形合练 · 24 题",
  },
];

export function ShapeRandomPage({ onStart }: ShapeRandomPageProps) {
  return (
    <div className="grid gap-5 md:grid-cols-3" lang="zh-CN">
      {MODES.map((card) => (
        <Frame key={card.mode} spacing="default">
          <FramePanel className="flex flex-col gap-4">
            <div className="mode-art">
              <span>
                {card.isRootGlyph ? <RootGlyph raw={card.art} size="chip" decorative /> : card.art}
              </span>
              <kbd>{card.keys}</kbd>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{card.eyebrow}</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">{card.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{card.description}</p>
            </div>
            <div className="mt-auto pt-2">
              <Button data-variant="solid" onClick={() => onStart(card.mode)}>
                {card.cta}
              </Button>
            </div>
          </FramePanel>
        </Frame>
      ))}
    </div>
  );
}

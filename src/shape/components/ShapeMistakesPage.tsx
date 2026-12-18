import { useState } from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel } from "@/components/reui/frame";
import { SHAPE_RULE_MAP } from "../data/rules";
import { rankedShapeKeys, rankedShapeRules, resolveMistakeItem } from "../engine";
import type { ImportedRimeDict, ShapeKeyRole, ShapeProgressData, ShapeRuleId } from "../types";
import { RootGlyph } from "./RootGlyph";

const ROLE_LABELS: Readonly<Record<ShapeKeyRole, string>> = {
  root: "字根",
  first: "首形",
  last: "末形",
  "combo-sound": "合练音码",
  "combo-shape": "合练形码",
};

type ShapeMistakesPageProps = {
  readonly progress: ShapeProgressData;
  readonly importedDict: ImportedRimeDict | null;
  readonly acceptDictVariants: boolean;
  readonly onStartMistakes: () => void;
  readonly onStartRandomChar: () => void;
  readonly onStartRuleDrill: (ruleId: ShapeRuleId) => void;
  readonly onGoPractice: () => void;
  readonly onResetProgress: () => void;
};

export function ShapeMistakesPage({
  progress,
  importedDict,
  acceptDictVariants,
  onStartMistakes,
  onStartRandomChar,
  onStartRuleDrill,
  onGoPractice,
  onResetProgress,
}: ShapeMistakesPageProps) {
  const [showAllKeys, setShowAllKeys] = useState(false);

  const keyStats = rankedShapeKeys(progress.keyStats);
  const ruleStats = rankedShapeRules(progress.ruleStats);
  const mistakes = Object.values(progress.mistakes).sort((a, b) => b.misses - a.misses);

  return (
    <div className="flex flex-col gap-6" lang="zh-CN">
      <Frame spacing="default">
        <FrameHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="shape-key-stats-heading" className="text-sm font-semibold">
                形码键位错误率
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                按字根、首形、末形与音形位置分别记录；常错键位会在随机拆码与随机字根中自动加练。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {keyStats.some((s) => s.errors > 0) && (
                <Button data-variant="solid" onClick={onStartRandomChar}>
                  去随机拆码加练
                </Button>
              )}
              {(progress.attempts > 0 || mistakes.length > 0 || progress.completed.length > 0) && (
                <AlertDialog>
                  <AlertDialogTrigger data-variant="ghost">重置形码进度</AlertDialogTrigger>
                  <AlertDialogBackdrop />
                  <AlertDialogContent keepMounted className="help-dialog">
                    <AlertDialogTitle>确认重置全部形码进度？</AlertDialogTitle>
                    <AlertDialogDescription>
                      将清空形码分组点亮、错题本、键位与规则统计。现有双拼进度不受任何影响。
                    </AlertDialogDescription>
                    <div className="mt-5 flex justify-end gap-2">
                      <AlertDialogClose>取消</AlertDialogClose>
                      <AlertDialogClose
                        data-variant="solid"
                        value="confirm"
                        action={onResetProgress}
                        data-agent-confirm="清空全部形码分组进度、统计与错题记录"
                      >
                        永久清空形码记录
                      </AlertDialogClose>
                    </div>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>
        </FrameHeader>
        <FramePanel>
          {keyStats.length > 0 ? (
            <div className="overflow-x-auto">
              {/* Compact static key-error summary table preserved for row-level accessibility and tests. */}
              <table className="mt-data-table w-full min-w-72 text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col">键位</th>
                    <th scope="col">角色</th>
                    <th scope="col" className="text-right">
                      错 / 尝试
                    </th>
                    <th scope="col" className="text-right">
                      错误率
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(showAllKeys ? keyStats : keyStats.slice(0, 8)).map((stat) => (
                    <tr key={`${stat.role}:${stat.key}`}>
                      <td>
                        <kbd>{stat.key.toUpperCase()}</kbd>
                      </td>
                      <td>{ROLE_LABELS[stat.role]}</td>
                      <td className="text-right tabular-nums">
                        {stat.errors} / {stat.attempts}
                      </td>
                      <td className="text-right font-semibold tabular-nums">
                        {Math.round((100 * stat.errors) / Math.max(stat.attempts, 1))}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {keyStats.length > 8 && (
                <Button
                  className="mt-3"
                  data-variant="ghost"
                  aria-expanded={showAllKeys}
                  onClick={() => setShowAllKeys(!showAllKeys)}
                >
                  {showAllKeys ? "只看前 8 个形码键位" : "查看全部形码键位"}
                </Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">从下一次形码练习开始记录键位错误率。</p>
          )}
        </FramePanel>
      </Frame>

      {ruleStats.length > 0 && (
        <Frame spacing="default">
          <FrameHeader>
            <div>
              <h2 className="text-sm font-semibold">六大取码规则诊断</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                快速识别哪条取码规则最容易卡壳，一键开启该规则定向强化。
              </p>
            </div>
          </FrameHeader>
          <FramePanel>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ruleStats.map((stat) => {
                const rule = SHAPE_RULE_MAP[stat.ruleId];
                if (!rule) return null;
                const rate = Math.round((100 * stat.errors) / Math.max(stat.attempts, 1));
                return (
                  <div
                    key={stat.ruleId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm font-medium">{rule.title}</strong>
                        <Badge variant={rate >= 25 ? "destructive-light" : "outline"}>
                          错误率 {rate}%
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        错 {stat.errors} / {stat.attempts} 次
                      </p>
                    </div>
                    <Button
                      data-variant="ghost"
                      aria-label={`定向练习${rule.title}`}
                      onClick={() => onStartRuleDrill(stat.ruleId)}
                    >
                      定向练
                    </Button>
                  </div>
                );
              })}
            </div>
          </FramePanel>
        </Frame>
      )}

      {mistakes.length > 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{mistakes.length} 道形码错题待复习</p>
            <Button data-variant="solid" onClick={onStartMistakes}>
              开始形码错题复习
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mistakes.map((mistake) => {
              const resolved = resolveMistakeItem(mistake, importedDict, acceptDictVariants);
              const modeLabel =
                mistake.mode === "root"
                  ? "字根"
                  : mistake.mode === "combo"
                    ? "四码音形"
                    : "单字形码";
              return (
                <Frame key={mistake.id} spacing="sm">
                  <FramePanel className="flex flex-col gap-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <strong className="text-3xl font-medium">
                        {resolved?.mode === "root" ? (
                          <RootGlyph entry={resolved.rootEntry} size="chip" />
                        ) : resolved ? (
                          resolved.entry.character
                        ) : (
                          mistake.target
                        )}
                      </strong>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{modeLabel}</Badge>
                        <kbd>{mistake.answer.toUpperCase()}</kbd>
                      </div>
                    </div>
                    {resolved?.mode === "root" && (
                      <p className="text-xs text-muted-foreground">{resolved.rootEntry.hint}</p>
                    )}
                    {resolved &&
                      resolved.mode !== "root" &&
                      resolved.entry.decomposition.length > 0 && (
                        <p className="font-mono text-xs text-muted-foreground">
                          {resolved.entry.decomposition.join(" → ")}
                        </p>
                      )}
                    <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                      <span>错过 {mistake.misses} 次</span>
                      <span>已巩固 {mistake.streak} / 3</span>
                    </div>
                  </FramePanel>
                </Frame>
              );
            })}
          </div>
        </div>
      ) : (
        <Frame spacing="default">
          <FramePanel className="py-12 text-center">
            <div className="mt-result-badge">✓</div>
            <h2 className="mt-4 text-lg font-semibold">形码错题本还是空的。</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              练习中按错的字根、难拆字和音形题会自动收集在这里，连续独立答对 3 次自动移出。
            </p>
            <div className="mt-5">
              <Button data-variant="solid" onClick={onGoPractice}>
                去形码进阶练习
              </Button>
            </div>
          </FramePanel>
        </Frame>
      )}
    </div>
  );
}

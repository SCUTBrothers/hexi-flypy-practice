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
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { Input } from "@ui-sdk/react/input";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameHeader, FramePanel } from "@/components/reui/frame";
import { SHAPE_BANK, SHAPE_BANK_VERIFIED_AT } from "../data/bank";
import { courseForKey, lookupCharEntry } from "../data/courses";
import { KEY_MNEMONIC_SHORT, SHAPE_ROOTS_BY_KEY, STROKE_BY_KEY } from "../data/roots";
import {
  OFFICIAL_RULES_URL,
  OFFICIAL_SEARCH_URL,
  SHAPE_RULES,
  SPECIAL_EXPLANATIONS,
} from "../data/rules";
import { buildShapeExplanation, extractHanCharacters, searchShapeRootKeys } from "../explain";
import {
  MAX_DICT_BYTES,
  clearImportedRimeDict,
  parseRimeDictionary,
  saveImportedRimeDict,
} from "../rime-dict";
import type {
  ImportedRimeDict,
  KeyboardLayer,
  LowercaseLetter,
  ShapeCharEntry,
  ShapePracticeMode,
  ShapePrefs,
} from "../types";
import { RootGlyph } from "./RootGlyph";
import { ShapeDecompChain } from "./ShapeExplainCard";
import { ShapeKeyboard } from "./ShapeKeyboard";

const WELCOME_LOOKUP_CHARS = ["鹤", "明", "中", "忠", "丰", "春", "国", "行"] as const;

type ShapeLayoutPageProps = {
  readonly selectedKey: LowercaseLetter;
  readonly onSelectKey: (key: LowercaseLetter) => void;
  readonly prefs: ShapePrefs;
  readonly onUpdatePrefs: (patch: Partial<ShapePrefs>) => void;
  readonly importedDict: ImportedRimeDict | null;
  readonly onDictChange: (dict: ImportedRimeDict | null) => void;
  readonly onPracticeGroup: (groupId: string) => void;
  readonly onPracticeCustomChars: (
    chars: readonly string[],
    mode: ShapePracticeMode,
    label: string,
  ) => void;
};

export function ShapeLayoutPage({
  selectedKey,
  onSelectKey,
  prefs,
  onUpdatePrefs,
  importedDict,
  onDictChange,
  onPracticeGroup,
  onPracticeCustomChars,
}: ShapeLayoutPageProps) {
  const [rootSearch, setRootSearch] = useState("");
  const [lookupInput, setLookupInput] = useState("");
  const [dictStatus, setDictStatus] = useState<{
    readonly tone: "info" | "success" | "destructive";
    readonly text: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const matchedKeys = searchShapeRootKeys(rootSearch);
  const effectiveKey: LowercaseLetter =
    rootSearch.trim() && matchedKeys.length > 0 && !matchedKeys.includes(selectedKey)
      ? matchedKeys[0]
      : selectedKey;

  const keyRoots = SHAPE_ROOTS_BY_KEY[effectiveKey];
  const keyStroke = STROKE_BY_KEY[effectiveKey];
  const keyComponents = keyRoots.filter((r) => r.kind === "component");
  const keySmall = keyRoots.filter((r) => r.kind === "small");
  const targetCourse = courseForKey(effectiveKey);

  const extracted = lookupInput.trim()
    ? extractHanCharacters(lookupInput, 40)
    : { chars: WELCOME_LOOKUP_CHARS, ignoredCount: 0, truncated: false };
  const uniqueChars = [...new Set(extracted.chars)];

  const lookupResults = uniqueChars.map((ch) => ({
    char: ch,
    entry: lookupCharEntry(ch, importedDict),
  }));
  const foundEntries = lookupResults
    .map((r) => r.entry)
    .filter((e): e is ShapeCharEntry => e !== null);
  const missingChars = lookupResults.filter((r) => r.entry === null).map((r) => r.char);
  const comboReadyEntries = foundEntries.filter((e) => e.codes.some((c) => Boolean(c.pinyin)));

  async function handleDictFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    if (file.size > MAX_DICT_BYTES) {
      setDictStatus({ tone: "destructive", text: "词典文件超过 20 MB 上限，请选择单字词典文件。" });
      return;
    }
    setImporting(true);
    setDictStatus(null);
    try {
      const text = await file.text();
      const parsed = parseRimeDictionary(text);
      if (parsed.charCount === 0) {
        setDictStatus({
          tone: "destructive",
          text:
            parsed.skippedSingleShape > 0
              ? `仅检测到 ${parsed.skippedSingleShape} 条 1 位形码简码，未识别到两位形码单字条目（需「汉字<Tab>音码~两位形码」或四码）。`
              : "未在文件中识别到「汉字<Tab>音码~两位形码」或「汉字<Tab>四码」单字条目。",
        });
        return;
      }
      const saved = await saveImportedRimeDict(file.name, parsed);
      onDictChange(saved);
      const skipNote =
        parsed.skippedSingleShape > 0
          ? `（已忽略 ${parsed.skippedSingleShape} 条 1 位形码简码）`
          : "";
      setDictStatus({
        tone: "success",
        text:
          saved.meta.storage === "indexeddb"
            ? `已本地导入 ${saved.meta.charCount} 个单字（${saved.meta.entryCount} 条编码）${skipNote}，仅存于当前浏览器 IndexedDB。`
            : `已加载 ${saved.meta.charCount} 个单字至当前会话内存${skipNote}（当前浏览器环境不可写 IndexedDB）。`,
      });
    } catch {
      setDictStatus({
        tone: "destructive",
        text: "读取词典文件失败，请确认文件为 UTF-8 编码文本。",
      });
    } finally {
      setImporting(false);
    }
  }

  async function handleClearDict() {
    await clearImportedRimeDict();
    onDictChange(null);
    setDictStatus({ tone: "info", text: "已移除本地导入的 Rime 词典数据。" });
  }

  return (
    <Tabs defaultValue="keys" className="flex flex-col gap-5" lang="zh-CN">
      <TabsList aria-label="字根速查栏目" className="shape-tabs-list">
        <TabsTab value="keys">26 键字根图</TabsTab>
        <TabsTab value="lookup">单字离线查码</TabsTab>
        <TabsTab value="rules">取码规则与词典</TabsTab>
      </TabsList>

      <TabsPanel value="keys" className="flex flex-col gap-5">
        <Frame spacing="default">
          <FrameHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">小鹤形码 26 键位图</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  输入单个字母直达键位，或按部件/口诀搜索；点击键帽查看完整笔画、部件口诀与小字。
                </p>
              </div>
              <Field className="w-full sm:w-64">
                <FieldLabel className="sr-only">搜索键位、字根或口诀</FieldLabel>
                <Input
                  type="search"
                  value={rootSearch}
                  onValueChange={setRootSearch}
                  placeholder="搜键位 / 字根 / 口诀（如 O、宝盖）"
                />
              </Field>
            </div>
          </FrameHeader>
          <FramePanel>
            <ShapeKeyboard
              layer={prefs.keyboardLayer}
              onLayerChange={(layer: KeyboardLayer) => onUpdatePrefs({ keyboardLayer: layer })}
              activeKey={effectiveKey}
              matchedKeys={rootSearch.trim() ? matchedKeys : undefined}
              onKey={(key) => {
                onSelectKey(key);
                if (rootSearch.trim().length === 1 && /^[a-z]$/i.test(rootSearch.trim())) {
                  setRootSearch("");
                }
              }}
            />
          </FramePanel>
        </Frame>

        <div className="grid gap-5 lg:grid-cols-2">
          <Frame spacing="default">
            <FramePanel className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <kbd className="inspect-key">{effectiveKey.toUpperCase()}</kbd>
                  <div>
                    <p className="text-xs text-muted-foreground">当前形码键位</p>
                    <h3 className="mt-0.5 text-lg font-semibold">
                      {KEY_MNEMONIC_SHORT[effectiveKey]}
                    </h3>
                  </div>
                </div>
                <Button data-variant="solid" onClick={() => onPracticeGroup(targetCourse.id)}>
                  练习「{targetCourse.label}」
                </Button>
              </div>

              {keyStroke && (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-background/40 px-3 py-2 text-sm">
                  <Badge variant="primary-light">笔画</Badge>
                  <RootGlyph entry={keyStroke} size="chip" />
                  <span>{keyStroke.hint}</span>
                </div>
              )}

              <div>
                <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                  部件字根（{keyComponents.length}）
                </h4>
                <div className="flex flex-col gap-2">
                  {keyComponents.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2 text-sm"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <RootGlyph entry={entry} size="chip" />
                        {entry.spokenName !== entry.root && (
                          <span className="text-xs text-muted-foreground">{entry.spokenName}</span>
                        )}
                      </span>
                      <span className="text-xs text-muted-foreground">{entry.hint}</span>
                    </div>
                  ))}
                </div>
              </div>
            </FramePanel>
          </Frame>

          <Frame spacing="default">
            <FramePanel className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">小字字根（{keySmall.length}）</h3>
                <Badge variant="outline">
                  {effectiveKey === "i"
                    ? "ch → I"
                    : effectiveKey === "u"
                      ? "sh → U"
                      : effectiveKey === "v"
                        ? "zh → V"
                        : effectiveKey === "o"
                          ? "无小字"
                          : `读音首字母 ${effectiveKey}`}
                </Badge>
              </div>

              {keySmall.length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {keySmall.map((entry) => (
                      <span
                        key={entry.id}
                        className="shape-small-chip"
                        data-rare={entry.isRareSmall || undefined}
                        title={entry.speechText}
                      >
                        {entry.root}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    作为字根用 {effectiveKey.toUpperCase()} 键；单独成字时仍按规则拆取首末两码。
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  O 键没有小字字根，专记「日、月、目」三个圆形意象部件。
                </p>
              )}

              <div className="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">
                <p>
                  已内置全部 331 字根与 {SHAPE_BANK.length} 个核验常用单字（核验日期{" "}
                  {SHAPE_BANK_VERIFIED_AT}）。
                </p>
                <a
                  className="mt-accent-link mt-1 inline-block underline"
                  href={OFFICIAL_RULES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  官方规则来源：小鹤音形官网 ↗
                </a>
              </div>
            </FramePanel>
          </Frame>
        </div>
      </TabsPanel>

      <TabsPanel value="lookup" className="flex flex-col gap-5">
        <Frame spacing="default">
          <FrameHeader>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <Field className="flex-1 min-w-56">
                <FieldLabel className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  输入或粘贴汉字（最多 40 字，离线查码）
                </FieldLabel>
                <Input
                  type="search"
                  value={lookupInput}
                  onValueChange={setLookupInput}
                  placeholder="例如：鹤明中忠丰春国行这建办主"
                />
              </Field>
              {foundEntries.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    data-variant="solid"
                    onClick={() =>
                      onPracticeCustomChars(
                        foundEntries.map((e) => e.character),
                        "char",
                        `自选字单（${foundEntries.length} 字 · 形码）`,
                      )
                    }
                  >
                    用已查 {foundEntries.length} 字练形码
                  </Button>
                  {comboReadyEntries.length > 0 && (
                    <Button
                      onClick={() =>
                        onPracticeCustomChars(
                          comboReadyEntries.map((e) => e.character),
                          "combo",
                          `自选字单（${comboReadyEntries.length} 字 · 音形）`,
                        )
                      }
                    >
                      练 4 键音形
                    </Button>
                  )}
                </div>
              )}
            </div>
          </FrameHeader>
          <FramePanel className="flex flex-col gap-4">
            {!lookupInput.trim() && (
              <p className="text-xs text-muted-foreground">
                默认展示 8 个典型例字；输入任意汉字可实时查看拆分过程、首末记忆口诀与 Rime
                输入示例。
              </p>
            )}
            {(extracted.ignoredCount > 0 || extracted.truncated) && (
              <p className="text-xs text-muted-foreground">
                {extracted.ignoredCount > 0
                  ? `已忽略 ${extracted.ignoredCount} 个非汉字字符。`
                  : ""}
                {extracted.truncated ? "超出上限，仅取前 40 个汉字。" : ""}
              </p>
            )}

            {missingChars.length > 0 && (
              <Alert variant="info" role="status">
                <AlertTitle>部分汉字未在离线库或本地词典收录</AlertTitle>
                <AlertDescription>
                  <span>
                    未收录：{missingChars.join("、")}（绝不猜测拆码）。可导入本地 Rime
                    词典扩展，或前往{" "}
                    <a
                      className="mt-accent-link underline"
                      href={OFFICIAL_SEARCH_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      小鹤官方查字站 ↗
                    </a>{" "}
                    核对。
                  </span>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {foundEntries.map((entry) => {
                const info = buildShapeExplanation(entry);
                const shapeUpper = (entry.firstKey + entry.lastKey).toUpperCase();
                return (
                  <div
                    key={entry.character}
                    className="flex flex-col gap-2.5 rounded-lg border border-border bg-background/40 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <strong className="text-2xl font-medium">{entry.character}</strong>
                        <kbd>{shapeUpper}</kbd>
                        <Badge variant="outline">{info.ruleTitle}</Badge>
                        {entry.tier === "dict" && <Badge variant="info-light">本地词典</Badge>}
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {entry.codes
                          .map(
                            (c) =>
                              `${c.fullCode}${c.avoidsFullCode ? "-" : ""}${c.rare ? "*" : ""}`,
                          )
                          .join(" · ")}
                      </span>
                    </div>

                    <ShapeDecompChain entry={entry} showKeys />

                    <p className="text-xs text-foreground">{info.selectionReason}</p>
                    {entry.tier !== "dict" && (
                      <p className="text-xs text-muted-foreground">
                        {info.first.normalizedRoot}({info.first.key.toUpperCase()})：
                        {info.first.reason}
                        {!info.sameFirstLast
                          ? ` ｜ ${info.last.normalizedRoot}(${info.last.key.toUpperCase()})：${info.last.reason}`
                          : ""}
                      </p>
                    )}
                    {info.dualRoleWarning && (
                      <Badge variant="warning-light">{info.dualRoleWarning.summary}</Badge>
                    )}
                    <p className="font-mono text-xs text-muted-foreground">
                      Rime：{entry.codes.map((c) => `${c.soundCode}/${c.shapeCode}`).join(" · ")}
                    </p>
                  </div>
                );
              })}
            </div>
          </FramePanel>
        </Frame>
      </TabsPanel>

      <TabsPanel value="rules" className="flex flex-col gap-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <Frame spacing="default">
            <FrameHeader>
              <h2 className="text-sm font-semibold">六大核心取码规则</h2>
            </FrameHeader>
            <FramePanel className="flex flex-col gap-3">
              {SHAPE_RULES.map((rule, idx) => (
                <div key={rule.id} className="rule">
                  <kbd>0{idx + 1}</kbd>
                  <p>
                    {rule.title}：{rule.detail}
                    <small>例字：{rule.examples.join(" · ")}</small>
                  </p>
                </div>
              ))}
            </FramePanel>
          </Frame>

          <Frame spacing="default">
            <FrameHeader>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">19 个典型难拆字精讲</h2>
                <Button
                  data-variant="ghost"
                  onClick={() =>
                    onPracticeCustomChars(
                      Object.keys(SPECIAL_EXPLANATIONS),
                      "char",
                      "19 难拆字专练",
                    )
                  }
                >
                  立即专练这 19 字
                </Button>
              </div>
            </FrameHeader>
            <FramePanel className="grid gap-2.5 sm:grid-cols-2">
              {Object.entries(SPECIAL_EXPLANATIONS).map(([char, spec]) => (
                <div
                  key={char}
                  className="flex flex-col gap-1 rounded-lg border border-border/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <strong className="text-base font-medium">{char}</strong>
                    <kbd>{spec.code.toUpperCase()}</kbd>
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">{spec.reason}</p>
                </div>
              ))}
            </FramePanel>
          </Frame>
        </div>

        <Frame spacing="default">
          <FrameHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">本地 Rime 词典扩展（纯浏览器离线）</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  可导入本机 `flypy_chars.dict.yaml`（支持 `音码~形码` 与 `四码`
                  格式），数据仅保存在当前浏览器，绝不上传。
                </p>
              </div>
              {importedDict && (
                <AlertDialog>
                  <AlertDialogTrigger data-variant="ghost">移除本地词典</AlertDialogTrigger>
                  <AlertDialogBackdrop />
                  <AlertDialogContent keepMounted className="help-dialog">
                    <AlertDialogTitle>确认移除本地词典？</AlertDialogTitle>
                    <AlertDialogDescription>
                      将清空浏览器中缓存的 {importedDict.meta.fileName}（
                      {importedDict.meta.charCount} 字）。内置 {SHAPE_BANK.length}{" "}
                      字题库与既有错题不受影响。
                    </AlertDialogDescription>
                    <div className="mt-5 flex justify-end gap-2">
                      <AlertDialogClose>取消</AlertDialogClose>
                      <AlertDialogClose
                        data-variant="solid"
                        value="confirm"
                        action={handleClearDict}
                        data-agent-confirm="永久移除已导入的本地 Rime 词典缓存"
                      >
                        永久移除词典数据
                      </AlertDialogClose>
                    </div>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </FrameHeader>
          <FramePanel className="flex flex-col gap-4">
            <FileInput
              accept={[".yaml", ".yml", ".txt"]}
              maxSize={MAX_DICT_BYTES}
              disabled={importing}
              onValueChange={(files) => {
                void handleDictFiles(files);
              }}
              onReject={() => {
                setDictStatus({
                  tone: "destructive",
                  text: "请选择 20 MB 以内的 .yaml、.yml 或 .txt 词典文件。",
                });
              }}
            >
              <FileInputDropzone className="shape-dropzone">
                <p className="text-sm font-medium">
                  {importing ? "正在解析本地词典…" : "拖放 Rime 单字词典文件到此处"}
                </p>
                <p className="text-xs text-muted-foreground">
                  支持制表符分隔的 `字\t音~形`（如 `爱\tai~py`）或 `字\t四码`（如 `鹤\thedn`）
                </p>
                <FileInputTrigger className="mt-2">选择 Rime 词典文件</FileInputTrigger>
              </FileInputDropzone>
            </FileInput>

            {importedDict && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background/40 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success-light">已载入</Badge>
                  <strong>{importedDict.meta.fileName}</strong>
                  <span className="text-muted-foreground tabular-nums">
                    {importedDict.meta.charCount} 字 · {importedDict.meta.entryCount} 条编码 ·{" "}
                    {importedDict.meta.storage === "indexeddb"
                      ? "IndexedDB 本地保存"
                      : "本次会话内存态"}
                  </span>
                </div>
                <label
                  className="mt-switch-label"
                  data-checked={prefs.acceptDictVariants || undefined}
                >
                  <Switch
                    checked={prefs.acceptDictVariants}
                    onCheckedChange={(checked) => onUpdatePrefs({ acceptDictVariants: checked })}
                  >
                    <SwitchThumb />
                  </Switch>
                  <span>兼容词典容错辅码</span>
                </label>
              </div>
            )}

            {dictStatus && (
              <Alert variant={dictStatus.tone} role="status">
                <AlertTitle>
                  {dictStatus.tone === "destructive" ? "词典导入提示" : "词典状态"}
                </AlertTitle>
                <AlertDescription>{dictStatus.text}</AlertDescription>
              </Alert>
            )}
          </FramePanel>
        </Frame>
      </TabsPanel>
    </Tabs>
  );
}

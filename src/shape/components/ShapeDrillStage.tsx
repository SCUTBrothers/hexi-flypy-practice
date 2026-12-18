import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Badge } from "@/components/reui/badge";
import { hasOpenLayer } from "../../dom";
import { today } from "../../practice";
import { SpeechCoach } from "../../speech";
import { playKeySound, type KeySound } from "../../key-sound";
import { courseById } from "../data/courses";
import { SHAPE_COURSES } from "../data/rules";
import { shapeAudioItem } from "../speech";
import {
  isLowercaseLetter,
  type LowercaseLetter,
  type ShapeAction,
  type ShapeItem,
  type ShapePracticeMode,
  type ShapePrefs,
  type ShapeProgressData,
  type ShapeSession,
  type SmallCharTier,
} from "../types";
import { RootGlyph } from "./RootGlyph";
import { ShapeExplainPanel, ShapeReviewBar } from "./ShapeExplainCard";
import { ShapeKeyboard } from "./ShapeKeyboard";

type AudioSnapshot = ReturnType<typeof SpeechCoach.snapshot>;

type ShapeDrillStageProps = {
  readonly session: ShapeSession;
  readonly progress: ShapeProgressData;
  readonly prefs: ShapePrefs;
  readonly onUpdatePrefs: (patch: Partial<ShapePrefs>) => void;
  readonly dispatch: (action: ShapeAction) => void;
  readonly onChooseGroup: (groupId: string, mode?: ShapePracticeMode) => void;
  readonly onRestart: () => void;
  readonly onNextRound: () => void;
  readonly onBackToList: () => void;
  readonly onTypingActivity: (active: boolean) => void;
  readonly keySound: KeySound;
  readonly audioSettings: { readonly autoRead: boolean; readonly rate: number };
  readonly onAudioSettings: (next: { readonly autoRead: boolean; readonly rate: number }) => void;
  readonly unlocked: boolean;
  readonly onUnlockAudio: () => void;
  readonly voice: AudioSnapshot;
  readonly anyOuterDialogOpen: boolean;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
};

function itemDisplayNode(item: ShapeItem, size: "chip" | "hero") {
  if (item.mode === "root") {
    return <RootGlyph entry={item.rootEntry} size={size} />;
  }
  return item.entry.character;
}

function activeKeyboardTargets(
  item: ShapeItem | undefined,
  input: string,
  showAnswer: boolean,
): { first: LowercaseLetter | ""; second: LowercaseLetter | "" } {
  if (!item || !showAnswer) return { first: "", second: "" };
  const idx = input.length;
  const primaryChar = item.answer[idx] ?? "";
  const nextChar = item.answer[idx + 1] ?? "";
  return {
    first: isLowercaseLetter(primaryChar) ? primaryChar : "",
    second: isLowercaseLetter(nextChar) ? nextChar : "",
  };
}

export function ShapeDrillStage({
  session,
  progress,
  prefs,
  onUpdatePrefs,
  dispatch,
  onChooseGroup,
  onRestart,
  onNextRound,
  onBackToList,
  onTypingActivity,
  keySound,
  audioSettings,
  onAudioSettings,
  unlocked,
  onUnlockAudio,
  voice,
  anyOuterDialogOpen,
  inputRef,
}: ShapeDrillStageProps) {
  const [answerHint, setAnswerHint] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [drillTyping, setDrillTyping] = useState(false);
  const [drillFocused, setDrillFocused] = useState(true);
  const [pressed, setPressed] = useState<{ key: string; wrong: boolean }>();
  const [mistakeSeq, setMistakeSeq] = useState(0);

  const composing = useRef(false);
  const focusAfterGroup = useRef(false);
  const releaseKey = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drillIdle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const current = session.items[session.index];
  const course = courseById(session.groupId);
  const accuracy = session.attempts ? Math.round((session.correct / session.attempts) * 100) : 0;
  const speed =
    session.activeMs > 1000 ? Math.round(session.index / (session.activeMs / 60000)) : null;

  const isCourseDone = (id: string) => {
    const c = courseById(id);
    return progress.completed.includes(`${id}:${c.mainMode}`);
  };

  const isCourseWarmed = (id: string) => {
    const c = courseById(id);
    return c.mainMode === "char" && progress.completed.includes(`${id}:root`);
  };

  const showCorrection = session.failed || session.revealed;
  const showExplain =
    !session.done && Boolean(current) && (showCorrection || prefs.splitHint || answerHint);
  const showKeysInExplain = session.revealed || answerHint || session.itemMistakes >= 2;

  const activeShapeStep =
    current?.mode === "char"
      ? session.input.length
      : current?.mode === "combo" && session.input.length >= 2
        ? session.input.length - 2
        : undefined;

  const kbTargets = activeKeyboardTargets(
    current,
    session.input,
    showKeysInExplain && !session.done,
  );

  // Reset transient answer hint when a new session starts (including browser history navigation).
  useEffect(() => {
    setAnswerHint(false);
  }, [session.items]);

  // Pause zenFade whenever an error correction card is open so the learner can read comfortably.
  useEffect(() => {
    if (showCorrection) {
      onTypingActivity(false);
    }
  }, [showCorrection, onTypingActivity]);

  useEffect(() => {
    if (!session.paused && !session.done) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [session.items, session.paused, session.done, inputRef]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || composing.current) return;
    if (el.value !== session.input) el.value = session.input;
    if (document.activeElement !== el) return;
    const end = el.value.length;
    if (el.selectionStart !== end || el.selectionEnd !== end) {
      el.setSelectionRange(end, end);
    }
  }, [session.input, session.index, inputRef]);

  useEffect(() => {
    if (
      unlocked &&
      audioSettings.autoRead &&
      !session.paused &&
      !session.done &&
      !anyOuterDialogOpen &&
      !groupOpen
    ) {
      SpeechCoach.speak(shapeAudioItem(current), audioSettings.rate);
    }
    return () => SpeechCoach.stop();
  }, [
    unlocked,
    audioSettings.autoRead,
    audioSettings.rate,
    current,
    session.paused,
    session.done,
    anyOuterDialogOpen,
    groupOpen,
  ]);

  useEffect(
    () => () => {
      clearTimeout(releaseKey.current);
      clearTimeout(drillIdle.current);
    },
    [],
  );

  function submit(rawValue: string) {
    if (composing.current) return;
    const letters = rawValue.toLowerCase();
    if (
      current &&
      !session.done &&
      !session.paused &&
      /^[a-z]{1,4}$/.test(letters) &&
      letters !== session.input &&
      !session.input.startsWith(letters)
    ) {
      const wrong = !current.acceptedAnswers.some((ans) => ans.startsWith(letters));
      playKeySound(keySound, wrong);
      setPressed({ key: letters.at(-1) ?? "", wrong });
      if (wrong) setMistakeSeq((seq) => seq + 1);
      clearTimeout(releaseKey.current);
      releaseKey.current = setTimeout(() => setPressed(undefined), 125);
      if (!wrong && !showCorrection) {
        onTypingActivity(true);
      } else {
        onTypingActivity(false);
      }
      setDrillTyping(true);
      clearTimeout(drillIdle.current);
      drillIdle.current = setTimeout(() => setDrillTyping(false), 650);
    }
    if ((answerHint || prefs.splitHint) && !session.revealed) {
      dispatch({ type: "hint" });
    }
    dispatch({
      type: "input",
      value: rawValue,
      now: Date.now(),
      day: today(),
    });
  }

  const submitRef = useRef(submit);
  submitRef.current = submit;
  const inputValRef = useRef(session.input);
  inputValRef.current = session.input;

  // Global snap-back for plain a-z letters & `?` reveal shortcut
  useEffect(() => {
    if (session.done || session.paused || anyOuterDialogOpen || groupOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.keyCode === 229) return;
      const activeEl = document.activeElement;
      if (
        activeEl?.closest(
          'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="textbox"], [role="dialog"], [popover]',
        )
      ) {
        return;
      }
      if (hasOpenLayer()) return;
      if (event.key === "?" || event.key === "/") {
        event.preventDefault();
        dispatch({ type: "reveal" });
        return;
      }
      if (!/^[a-z]$/i.test(event.key)) return;
      const field = inputRef.current;
      if (!field || field.disabled) return;
      event.preventDefault();
      composing.current = false;
      field.focus({ preventScroll: true });
      submitRef.current(inputValRef.current + event.key.toLowerCase());
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [session.done, session.paused, anyOuterDialogOpen, groupOpen, dispatch, inputRef]);

  function playCurrent() {
    if (!session.done && !session.paused) {
      onUnlockAudio();
      const payload = shapeAudioItem(current);
      if (payload) SpeechCoach.speak(payload, audioSettings.rate);
    }
  }

  const groupButtons =
    session.page === "practice" &&
    SHAPE_COURSES.map((c) => (
      <Button
        key={c.id}
        onClick={() => {
          if (groupOpen) {
            focusAfterGroup.current = true;
            setGroupOpen(false);
          }
          setAnswerHint(false);
          if (c.id !== session.groupId) onChooseGroup(c.id);
          else inputRef.current?.focus({ preventScroll: true });
        }}
        className="course-card"
        aria-current={session.groupId === c.id ? "step" : undefined}
      >
        <span className="course-number">
          {isCourseDone(c.id) ? "✓" : isCourseWarmed(c.id) ? "•" : c.number}
        </span>
        <span className="min-w-0">
          <strong>{c.label}</strong>
          <small>{c.subtitle}</small>
        </span>
      </Button>
    ));

  const previousStream = session.items.slice(Math.max(0, session.index - 2), session.index);
  const upcomingStream = session.items.slice(session.index + 1, session.index + 6);

  const stageTitle =
    session.customLabel ??
    (session.page === "practice"
      ? course.label
      : session.page === "mistakes"
        ? "形码错题复习"
        : session.mode === "root"
          ? "随机字根测验"
          : session.mode === "combo"
            ? "随机音形合练"
            : "随机拆码测验");

  const inputLabel =
    current?.mode === "root"
      ? "字根键位输入"
      : current?.mode === "combo"
        ? "音形四码输入"
        : "形码输入";

  const inputPlaceholder =
    current?.mode === "root"
      ? "输入 1 位字根键"
      : current?.mode === "combo"
        ? "输入 4 位音形码"
        : "输入 2 位形码";

  if (session.done) {
    return (
      <div className="mt-drill-stage" lang="zh-CN">
        <section className="mt-drill-result" aria-label="本轮形码练习结果">
          <div className="mt-result-badge">✓</div>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight">本轮练习完成</h2>
          <p className="mt-2 text-sm text-muted-foreground">{stageTitle}</p>
          <dl className="mt-drill-kpis">
            <div>
              <dt>正确率</dt>
              <dd className="tabular-nums">
                <strong>{accuracy}%</strong>
              </dd>
            </div>
            <div>
              <dt>完成题数</dt>
              <dd className="tabular-nums">
                <strong>{session.items.length}</strong>
              </dd>
            </div>
            <div>
              <dt>输入速度</dt>
              <dd className="tabular-nums">
                <strong>{speed ?? "—"}</strong>
                <span> 题/分</span>
              </dd>
            </div>
            <div>
              <dt>错误尝试</dt>
              <dd className="tabular-nums">
                <strong>{session.attempts - session.correct}</strong>
              </dd>
            </div>
          </dl>
          {session.lastReview && (
            <ShapeReviewBar
              key={`${session.lastReview.item.id}-${session.index}`}
              review={session.lastReview}
            />
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            {session.assisted > 0
              ? "本轮使用了提示或自动揭晓；独立完成且正确率达到 90% 可点亮分组。"
              : "每一次拆解，都让鹤形落键更稳一步。"}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              onClick={() => {
                setAnswerHint(false);
                onRestart();
              }}
            >
              再练一轮
            </Button>
            <Button
              data-variant="solid"
              onClick={() => {
                setAnswerHint(false);
                onNextRound();
              }}
            >
              {session.page === "practice" ? "继续下一阶段" : "返回列表"}
            </Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mt-drill-stage" lang="zh-CN">
      <div className="mt-config-bar mt-chrome-fade" role="toolbar" aria-label="形码练习配置">
        {session.page !== "practice" && (
          <>
            <Button data-variant="ghost" className="mt-bar-btn" onClick={onBackToList}>
              返回列表
            </Button>
            <span className="mt-bar-sep" aria-hidden="true" />
          </>
        )}

        {session.page === "practice" && (
          <>
            <Dialog
              open={groupOpen}
              onOpenChange={(open) => {
                if (open) focusAfterGroup.current = false;
                setGroupOpen(open);
              }}
            >
              <DialogTrigger className="mt-bar-btn group-switch">切换形码分组</DialogTrigger>
              <DialogBackdrop />
              <DialogContent
                className="group-dialog"
                initialFocus='[aria-current="step"]'
                finalFocus={() => (focusAfterGroup.current ? inputRef.current : null)}
              >
                <DialogTitle>选择形码分组</DialogTitle>
                <DialogDescription>按学习阶段选择，打勾表示主模式已独立掌握。</DialogDescription>
                <div className="group-options">{groupButtons}</div>
                <DialogClose data-variant="ghost">取消</DialogClose>
              </DialogContent>
            </Dialog>

            {course.modes.length > 1 && (
              <>
                <span className="mt-bar-sep" aria-hidden="true" />
                <SegmentedControl
                  aria-label="形码练习类型"
                  value={session.mode}
                  onValueChange={(value) => {
                    if (value === "root" || value === "char" || value === "combo") {
                      setAnswerHint(false);
                      onChooseGroup(session.groupId, value);
                    }
                  }}
                  className="choice"
                >
                  {course.modes.includes("root") && (
                    <SegmentedControlItem value="root">字根识记</SegmentedControlItem>
                  )}
                  {course.modes.includes("char") && (
                    <SegmentedControlItem value="char">单字拆码</SegmentedControlItem>
                  )}
                </SegmentedControl>
              </>
            )}

            {session.groupId === "shape-small-all" && session.mode === "root" && (
              <>
                <span className="mt-bar-sep" aria-hidden="true" />
                <SegmentedControl
                  aria-label="小字分层"
                  value={prefs.smallTier}
                  onValueChange={(value) => {
                    if (value === "all" || value === "common" || value === "rare") {
                      onUpdatePrefs({ smallTier: value as SmallCharTier });
                    }
                  }}
                  className="choice"
                >
                  <SegmentedControlItem value="all">全部小字</SegmentedControlItem>
                  <SegmentedControlItem value="common">高频</SegmentedControlItem>
                  <SegmentedControlItem value="rare">冷门易错</SegmentedControlItem>
                </SegmentedControl>
              </>
            )}
            <span className="mt-bar-sep" aria-hidden="true" />
          </>
        )}

        <label className="mt-switch-label" data-checked={prefs.splitHint || undefined}>
          <Switch
            checked={prefs.splitHint}
            onCheckedChange={(checked) => {
              onUpdatePrefs({ splitHint: checked });
              if (checked) dispatch({ type: "hint" });
            }}
          >
            <SwitchThumb />
          </Switch>
          <span>拆字提示</span>
        </label>

        <label className="mt-switch-label" data-checked={prefs.mnemonicHint || undefined}>
          <Switch
            checked={prefs.mnemonicHint}
            onCheckedChange={(checked) => onUpdatePrefs({ mnemonicHint: checked })}
          >
            <SwitchThumb />
          </Switch>
          <span>口诀提示</span>
        </label>

        <label className="mt-switch-label" data-checked={answerHint || undefined}>
          <Switch
            checked={answerHint}
            onCheckedChange={(checked) => {
              setAnswerHint(checked);
              if (checked) dispatch({ type: "hint" });
            }}
          >
            <SwitchThumb />
          </Switch>
          <span>形码答案提示</span>
        </label>
      </div>

      {session.page === "practice" && (
        <div className="course-grid mt-chrome-fade" aria-label="形码进阶分组">
          {groupButtons}
        </div>
      )}

      <div className="mt-arena-body">
        <div className="mt-stage-meta">
          <div className="mt-stage-identity">
            <h2 className="mt-stage-title">{stageTitle}</h2>
            {session.page === "practice" && (
              <p className="text-xs text-muted-foreground mt-chrome-fade">{course.description}</p>
            )}
          </div>
          <div className="mt-live-stats tabular-nums">
            <strong className="mt-live-progress">
              {session.index + 1} / {session.items.length}
            </strong>
            <span>
              正确率 <b>{session.attempts ? `${accuracy}%` : "—"}</b>
            </span>
            <span>
              <b>{speed ?? "—"}</b> 题/分
            </span>
            <Button
              data-variant="ghost"
              className="mt-inline-action mt-chrome-fade"
              onClick={() => {
                dispatch({ type: "pause" });
                SpeechCoach.stop();
                onTypingActivity(false);
              }}
            >
              {session.paused ? "继续练习" : "暂停练习"}
            </Button>
          </div>
        </div>

        <Progress
          value={(session.index / Math.max(session.items.length, 1)) * 100}
          aria-label="形码本轮完成进度"
          className="mt-progress w-full min-w-0"
        >
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>

        <div
          className="mt-drill-hero"
          data-blurred={!drillFocused && !session.paused ? "true" : undefined}
          onClick={() => {
            if (!session.paused) inputRef.current?.focus({ preventScroll: true });
          }}
        >
          {session.paused ? (
            <div className="mt-paused-box">
              <div className="question-word text-3xl">稍作休息</div>
              <p className="mt-3 text-sm text-muted-foreground">准备好了，再继续。</p>
            </div>
          ) : (
            <>
              <div className="mt-drill-stream">
                <div className="mt-stream-side mt-stream-past" aria-hidden="true">
                  {previousStream.map((item, idx) => (
                    <span key={`${item.id}-${session.index - previousStream.length + idx}`}>
                      {itemDisplayNode(item, "chip")}
                    </span>
                  ))}
                </div>

                <div
                  className="mt-stream-active"
                  data-half={session.input.length > 0 ? "true" : undefined}
                  data-error={session.error ? "true" : undefined}
                  data-shake={
                    session.error && mistakeSeq ? (mistakeSeq % 2 === 0 ? "a" : "b") : undefined
                  }
                >
                  <span
                    className="mt-drill-caret"
                    data-offset={Math.min(session.input.length, 1)}
                    data-typing={drillTyping || undefined}
                    data-error={session.error ? "true" : undefined}
                    aria-hidden="true"
                  />
                  <div className="question-word shape-question-word" data-testid="shape-question">
                    {current ? itemDisplayNode(current, "hero") : ""}
                  </div>
                </div>

                <div className="mt-stream-side mt-stream-future" aria-hidden="true">
                  {upcomingStream.map((item, idx) => (
                    <span
                      key={`${item.id}-${session.index + 1 + idx}`}
                      className="shape-future-chip"
                    >
                      {itemDisplayNode(item, "chip")}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-drill-hints">
                {current?.mode === "combo" && (
                  <p className="mt-pinyin-readout" data-testid="shape-combo-pinyin">
                    {current.contextWord ? `${current.contextWord} · ` : ""}
                    {current.pinyin}
                  </p>
                )}
                {current?.mode === "root" && current.rootEntry.glyph.kind !== "descriptive" && (
                  <p className="mt-sound-readout">
                    {current.rootEntry.kind === "stroke"
                      ? "笔画"
                      : current.rootEntry.kind === "component"
                        ? "部件"
                        : "小字"}
                    {prefs.mnemonicHint && current.rootEntry.kind !== "small"
                      ? ` · ${current.rootEntry.spokenName}`
                      : ""}
                  </p>
                )}
                {current?.mode === "char" && current.entry.tier === "dict" && (
                  <Badge variant="info-light">本地词典</Badge>
                )}
              </div>
            </>
          )}

          <Field className="mt-code-field">
            <FieldLabel className="sr-only">{inputLabel}</FieldLabel>
            <Input
              ref={inputRef}
              value={session.input}
              onFocus={(event) => {
                setDrillFocused(true);
                const el = event.currentTarget;
                const end = el.value.length;
                el.setSelectionRange(end, end);
              }}
              onBlur={() => {
                composing.current = false;
                setDrillFocused(false);
              }}
              onValueChange={(value, details) => {
                const nativeEvent = details.event;
                if (nativeEvent && "isComposing" in nativeEvent && !nativeEvent.isComposing) {
                  composing.current = false;
                }
                const letters = value.toLowerCase();
                if (
                  current &&
                  (current.acceptedAnswers.includes(letters) ||
                    !current.acceptedAnswers.some((ans) => ans.startsWith(letters)))
                ) {
                  details.cancel();
                }
                submit(value);
              }}
              disabled={session.paused}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={(e) => {
                composing.current = false;
                const text = e.data || e.currentTarget.value;
                submit(/^[a-z]+$/i.test(text) ? text : "中文");
              }}
              onKeyDown={(e) => {
                if (!e.nativeEvent.isComposing && e.key !== "Process" && e.keyCode !== 229) {
                  composing.current = false;
                }
                if (e.key === " " && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                  e.preventDefault();
                  playCurrent();
                }
                if (
                  (e.key === "?" || e.key === "/") &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  dispatch({ type: "reveal" });
                }
              }}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={inputPlaceholder}
              data-mistyped={!!session.error || undefined}
              data-partial={!!session.input || undefined}
              className={`typing-input ${current?.mode === "combo" ? "shape-typing-4" : ""}`}
            />
          </Field>

          <div
            className={`code-steps ${current?.mode === "combo" ? "shape-steps-combo" : ""}`}
            aria-hidden="true"
          >
            {current?.mode === "combo" ? (
              <>
                <span className="shape-step-group">
                  <i
                    data-filled={session.input.length >= 1 || undefined}
                    data-locked={session.input.length >= 2 || undefined}
                    data-error={session.error && session.input.length < 2 ? "true" : undefined}
                  />
                  <i
                    data-filled={session.input.length >= 2 || undefined}
                    data-locked={session.input.length >= 2 || undefined}
                    data-error={session.error && session.input.length < 2 ? "true" : undefined}
                  />
                </span>
                <span className="shape-step-divider" />
                <span className="shape-step-group">
                  <i
                    data-filled={session.input.length >= 3 || undefined}
                    data-error={session.error && session.input.length >= 2 ? "true" : undefined}
                  />
                  <i
                    data-filled={session.input.length >= 4 || undefined}
                    data-error={session.error && session.input.length >= 2 ? "true" : undefined}
                  />
                </span>
              </>
            ) : (
              Array.from({ length: current?.answer.length ?? 2 }, (_, idx) => (
                <i
                  key={idx}
                  data-filled={session.input.length > idx || undefined}
                  data-error={!!session.error || undefined}
                />
              ))
            )}
          </div>

          <div className="mt-drill-feedback" aria-live="polite">
            {session.error ? (
              <span className="mt-error-text">{session.error}</span>
            ) : (answerHint || session.revealed) && current ? (
              <span className="mt-accent-text">正确按键：{current.answer.toUpperCase()}</span>
            ) : !drillFocused && !session.paused ? (
              <span className="text-muted-foreground">按任意字母键或点击此处继续输入</span>
            ) : (
              <span className="text-muted-foreground">
                英文输入法 · 按 ? 看拆解 · 空格朗读 · 输对自动下一题
              </span>
            )}
          </div>

          {showExplain && current && (
            <div className="shape-explain-dock">
              <ShapeExplainPanel
                item={current}
                showKeys={showKeysInExplain}
                showMnemonics={prefs.mnemonicHint}
                activeShapeStep={activeShapeStep}
              />
            </div>
          )}
        </div>

        <div className="mt-restart-row">
          <Button
            data-variant="ghost"
            className="mt-restart-btn"
            onClick={() => {
              setAnswerHint(false);
              onRestart();
            }}
          >
            重新开始
          </Button>
          <Button
            data-variant="ghost"
            className="mt-restart-btn mt-chrome-fade"
            disabled={session.paused}
            onClick={() => {
              dispatch({ type: "reveal" });
              inputRef.current?.focus({ preventScroll: true });
            }}
          >
            查看本题拆解
          </Button>
          <Button
            data-variant="ghost"
            className="mt-restart-btn mt-chrome-fade"
            aria-pressed={prefs.showKeyboard}
            onClick={() => {
              onUpdatePrefs({ showKeyboard: !prefs.showKeyboard });
              inputRef.current?.focus({ preventScroll: true });
            }}
          >
            {prefs.showKeyboard ? "收起形码键盘" : "显示形码键盘"}
          </Button>
        </div>

        {session.lastReview && (
          <ShapeReviewBar
            key={`${session.lastReview.item.id}-${session.index}`}
            review={session.lastReview}
          />
        )}

        {prefs.showKeyboard && (
          <section className="mt-keymap-dock" aria-label="小鹤形码虚拟键盘">
            <ShapeKeyboard
              layer={prefs.keyboardLayer}
              onLayerChange={(layer) => onUpdatePrefs({ keyboardLayer: layer })}
              selectedKeys={session.page === "practice" ? course.highlightKeys : ""}
              activeKey={kbTargets.first}
              secondaryKey={kbTargets.second}
              pressed={pressed}
              onKey={(k) => {
                submit(session.input + k);
                inputRef.current?.focus({ preventScroll: true });
              }}
            />
          </section>
        )}

        <div className="audio-toolbar mt-chrome-fade">
          <Button
            data-variant="ghost"
            onClick={playCurrent}
            disabled={!voice.available || session.paused}
            className="mt-bar-btn"
          >
            朗读本题
          </Button>
          <span className="mt-bar-sep" aria-hidden="true" />
          <SegmentedControl
            aria-label="形码朗读速度"
            value={String(audioSettings.rate)}
            onValueChange={(value) => {
              if (value) onAudioSettings({ ...audioSettings, rate: Number(value) });
            }}
            className="choice"
          >
            <SegmentedControlItem value="0.65">慢速</SegmentedControlItem>
            <SegmentedControlItem value="0.8">适中</SegmentedControlItem>
            <SegmentedControlItem value="1">正常</SegmentedControlItem>
          </SegmentedControl>
          <span className="mt-bar-sep" aria-hidden="true" />
          <label className="mt-switch-label" data-checked={audioSettings.autoRead || undefined}>
            <Switch
              checked={audioSettings.autoRead}
              disabled={!voice.available}
              onCheckedChange={(checked) => {
                onUnlockAudio();
                onAudioSettings({ ...audioSettings, autoRead: checked });
              }}
            >
              <SwitchThumb />
            </Switch>
            <span>形码自动朗读</span>
          </label>
          <p aria-live="polite" className="mt-voice-status">
            {voice.message}
          </p>
        </div>
      </div>
    </div>
  );
}

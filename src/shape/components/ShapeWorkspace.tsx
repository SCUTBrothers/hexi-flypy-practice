import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { KeySound } from "../../key-sound";
import { today } from "../../practice";
import { SpeechCoach } from "../../speech";
import { courseById } from "../data/courses";
import { SHAPE_COURSES } from "../data/rules";
import { createShapeSession, shapeReducer } from "../engine";
import { loadImportedRimeDict } from "../rime-dict";
import { loadShapePrefs, loadShapeProgress, saveShapePrefs, saveShapeProgress } from "../storage";
import type {
  ImportedRimeDict,
  LowercaseLetter,
  ShapePage,
  ShapePracticeMode,
  ShapePrefs,
  ShapeRuleId,
} from "../types";
import { ShapeDrillStage } from "./ShapeDrillStage";
import { ShapeLayoutPage } from "./ShapeLayoutPage";
import { ShapeMistakesPage } from "./ShapeMistakesPage";
import { ShapeRandomPage } from "./ShapeRandomPage";

export type ShapeSummaryMeta = {
  readonly todayCount: number;
  readonly masteredCount: number;
  readonly mistakeCount: number;
  readonly dictCharCount: number;
  readonly hasActiveSession: boolean;
};

type ShapeWorkspaceProps = {
  readonly page: ShapePage;
  readonly routeGroupId?: string;
  readonly routeLayoutKey?: LowercaseLetter;
  readonly onNavigate: (next: {
    readonly page: ShapePage;
    readonly groupId?: string;
    readonly layoutKey?: LowercaseLetter;
  }) => void;
  readonly onTypingActivity: (active: boolean) => void;
  readonly onSummaryChange: (summary: ShapeSummaryMeta) => void;
  readonly keySound: KeySound;
  readonly audioSettings: { readonly autoRead: boolean; readonly rate: number };
  readonly onAudioSettings: (next: { readonly autoRead: boolean; readonly rate: number }) => void;
  readonly unlocked: boolean;
  readonly onUnlockAudio: () => void;
  readonly voice: ReturnType<typeof SpeechCoach.snapshot>;
  readonly anyOuterDialogOpen: boolean;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
};

const PAGE_HEADINGS: Readonly<
  Record<ShapePage, { readonly title: string; readonly description: string }>
> = {
  practice: {
    title: "形码分组进阶",
    description: "8 组覆盖 6 笔画、88 部件、237 小字、6 规则与 4 键音形合练。",
  },
  random: {
    title: "形码随机测验",
    description: "打乱全库检验拆字与字根反射，自动加权薄弱形码键位。",
  },
  mistakes: {
    title: "形码错题本",
    description: "按角色与取码规则双维诊断，连续独立答对 3 次自动移出。",
  },
  layout: {
    title: "字根与拆字速查",
    description: "26 键三层字根图、离线单字拆解查询、六大规则与本地 Rime 词典扩展。",
  },
};

export default function ShapeWorkspace({
  page,
  routeGroupId,
  routeLayoutKey,
  onNavigate,
  onTypingActivity,
  onSummaryChange,
  keySound,
  audioSettings,
  onAudioSettings,
  unlocked,
  onUnlockAudio,
  voice,
  anyOuterDialogOpen,
  inputRef,
}: ShapeWorkspaceProps) {
  const [prefs, setPrefs] = useState<ShapePrefs>(loadShapePrefs);
  const [groupId, setGroupId] = useState<string>(
    () => courseById(routeGroupId ?? SHAPE_COURSES[0].id).id,
  );
  const [layoutKey, setLayoutKey] = useState<LowercaseLetter>(routeLayoutKey ?? "a");
  const [importedDict, setImportedDict] = useState<ImportedRimeDict | null>(null);
  const [saveError, setSaveError] = useState("");

  const [state, dispatch] = useReducer(shapeReducer, undefined, () => {
    const initialProgress = loadShapeProgress();
    const course = courseById(routeGroupId ?? SHAPE_COURSES[0].id);
    return {
      progress: initialProgress,
      session:
        page === "practice"
          ? createShapeSession({
              page: "practice",
              groupId: course.id,
              mode: course.mainMode,
              progress: initialProgress,
              smallTier: prefs.smallTier,
              acceptDictVariants: prefs.acceptDictVariants,
            })
          : null,
    };
  });

  const { progress, session } = state;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const dictRef = useRef(importedDict);
  dictRef.current = importedDict;

  useEffect(() => {
    let active = true;
    void loadImportedRimeDict().then((loaded) => {
      if (active && loaded) setImportedDict(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!saveShapeProgress(progress)) {
      setSaveError("当前浏览器无法保存形码进度，本次仍可继续练习。");
    } else {
      setSaveError("");
    }
  }, [progress]);

  useEffect(() => {
    saveShapePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) dispatch({ type: "tick", now: Date.now() });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<ShapePrefs>) => {
      const prev = prefsRef.current;
      const next = { ...prev, ...patch };
      prefsRef.current = next;
      setPrefs(next);
      if (
        patch.smallTier &&
        patch.smallTier !== prev.smallTier &&
        page === "practice" &&
        groupId === "shape-small-all" &&
        sessionRef.current?.mode === "root"
      ) {
        dispatch({
          type: "start",
          session: createShapeSession({
            page: "practice",
            groupId,
            mode: "root",
            progress: progressRef.current,
            smallTier: next.smallTier,
            dict: dictRef.current,
            acceptDictVariants: next.acceptDictVariants,
          }),
        });
      }
    },
    [page, groupId],
  );

  const startPracticeCourse = useCallback(
    (nextGroupId: string, nextMode?: ShapePracticeMode) => {
      SpeechCoach.stop();
      onTypingActivity(false);
      const course = courseById(nextGroupId);
      const resolvedMode = nextMode && course.modes.includes(nextMode) ? nextMode : course.mainMode;
      setGroupId(course.id);
      dispatch({
        type: "start",
        session: createShapeSession({
          page: "practice",
          groupId: course.id,
          mode: resolvedMode,
          progress: progressRef.current,
          smallTier: prefsRef.current.smallTier,
          dict: dictRef.current,
          acceptDictVariants: prefsRef.current.acceptDictVariants,
        }),
      });
    },
    [onTypingActivity],
  );

  // Sync external route changes (nav clicks / hash navigation)
  const skipNextRouteReset = useRef(false);
  const navigateInternal = useCallback(
    (next: {
      readonly page: ShapePage;
      readonly groupId?: string;
      readonly layoutKey?: LowercaseLetter;
    }) => {
      if (
        next.page !== page ||
        next.groupId !== routeGroupId ||
        next.layoutKey !== routeLayoutKey
      ) {
        skipNextRouteReset.current = true;
      }
      onNavigate(next);
    },
    [page, routeGroupId, routeLayoutKey, onNavigate],
  );

  const prevRouteRef = useRef({ page, routeGroupId, routeLayoutKey });
  useEffect(() => {
    const prev = prevRouteRef.current;
    prevRouteRef.current = { page, routeGroupId, routeLayoutKey };
    if (
      prev.page === page &&
      prev.routeGroupId === routeGroupId &&
      prev.routeLayoutKey === routeLayoutKey
    ) {
      return;
    }
    if (skipNextRouteReset.current) {
      skipNextRouteReset.current = false;
      return;
    }
    if (page === "layout" && prev.page === "layout") {
      setLayoutKey(routeLayoutKey ?? "a");
      return;
    }
    SpeechCoach.stop();
    onTypingActivity(false);
    if (routeLayoutKey) setLayoutKey(routeLayoutKey);
    if (page === "practice") {
      startPracticeCourse(routeGroupId ?? groupId);
    } else if (page === "layout" || page === "random" || page === "mistakes") {
      dispatch({ type: "start", session: null });
    }
  }, [page, routeGroupId, routeLayoutKey, groupId, onTypingActivity, startPracticeCourse]);

  // Publish live progress summary to outer shell header badge and footer
  useEffect(() => {
    const masteredCount = SHAPE_COURSES.filter((c) =>
      progress.completed.includes(`${c.id}:${c.mainMode}`),
    ).length;
    onSummaryChange({
      todayCount: progress.days[today()] ?? 0,
      masteredCount,
      mistakeCount: Object.keys(progress.mistakes).length,
      dictCharCount: importedDict?.meta.charCount ?? 0,
      hasActiveSession: Boolean(session && !session.done),
    });
  }, [progress, importedDict, session, onSummaryChange]);

  function startRandom(mode: ShapePracticeMode) {
    SpeechCoach.stop();
    onTypingActivity(false);
    dispatch({
      type: "start",
      session: createShapeSession({
        page: "random",
        mode,
        progress,
        dict: importedDict,
        acceptDictVariants: prefs.acceptDictVariants,
      }),
    });
  }

  function startRuleDrill(ruleId: ShapeRuleId) {
    SpeechCoach.stop();
    onTypingActivity(false);
    navigateInternal({ page: "random" });
    dispatch({
      type: "start",
      session: createShapeSession({
        page: "random",
        mode: "char",
        progress,
        ruleFilter: ruleId,
        dict: importedDict,
        acceptDictVariants: prefs.acceptDictVariants,
      }),
    });
  }

  function startMistakes() {
    SpeechCoach.stop();
    onTypingActivity(false);
    dispatch({
      type: "start",
      session: createShapeSession({
        page: "mistakes",
        progress,
        dict: importedDict,
        acceptDictVariants: prefs.acceptDictVariants,
      }),
    });
  }

  function startCustomChars(chars: readonly string[], mode: ShapePracticeMode, label: string) {
    SpeechCoach.stop();
    onTypingActivity(false);
    navigateInternal({ page: "random" });
    dispatch({
      type: "start",
      session: createShapeSession({
        page: "random",
        mode,
        progress,
        customChars: chars,
        customLabel: label,
        dict: importedDict,
        acceptDictVariants: prefs.acceptDictVariants,
      }),
    });
  }

  function handleNextRound() {
    if (!session) return;
    if (session.page === "practice") {
      const course = courseById(session.groupId);
      if (session.mode === "root" && course.modes.includes("char")) {
        startPracticeCourse(course.id, "char");
        return;
      }
      const nextIdx =
        (SHAPE_COURSES.findIndex((c) => c.id === course.id) + 1) % SHAPE_COURSES.length;
      const nextCourse = SHAPE_COURSES[nextIdx];
      navigateInternal({ page: "practice", groupId: nextCourse.id });
      startPracticeCourse(nextCourse.id);
      return;
    }
    SpeechCoach.stop();
    dispatch({ type: "start", session: null });
  }

  function handleRestart() {
    if (!session) return;
    if (session.ruleFilter) {
      startRuleDrill(session.ruleFilter);
      return;
    }
    if (session.customLabel) {
      const chars = session.items
        .map((i) => (i.mode === "root" ? null : i.entry.character))
        .filter((c): c is string => c !== null);
      startCustomChars(chars, session.mode, session.customLabel);
      return;
    }
    if (session.page === "practice") {
      startPracticeCourse(session.groupId, session.mode);
    } else if (session.page === "mistakes") {
      startMistakes();
    } else {
      startRandom(session.mode);
    }
  }

  return (
    <>
      {saveError && (
        <p className="mt-alert-banner" role="alert">
          {saveError}
        </p>
      )}

      {!session && (
        <div className="page-heading">
          <h1>{PAGE_HEADINGS[page].title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{PAGE_HEADINGS[page].description}</p>
        </div>
      )}

      {session && page !== "layout" && (
        <ShapeDrillStage
          session={session}
          progress={progress}
          prefs={prefs}
          onUpdatePrefs={updatePrefs}
          dispatch={dispatch}
          onChooseGroup={(nextId, nextMode) => {
            navigateInternal({ page: "practice", groupId: nextId });
            startPracticeCourse(nextId, nextMode);
          }}
          onRestart={handleRestart}
          onNextRound={handleNextRound}
          onBackToList={() => {
            SpeechCoach.stop();
            onTypingActivity(false);
            dispatch({ type: "start", session: null });
          }}
          onTypingActivity={onTypingActivity}
          keySound={keySound}
          audioSettings={audioSettings}
          onAudioSettings={onAudioSettings}
          unlocked={unlocked}
          onUnlockAudio={onUnlockAudio}
          voice={voice}
          anyOuterDialogOpen={anyOuterDialogOpen}
          inputRef={inputRef}
        />
      )}

      {!session && page === "random" && <ShapeRandomPage onStart={startRandom} />}

      {!session && page === "mistakes" && (
        <ShapeMistakesPage
          progress={progress}
          importedDict={importedDict}
          acceptDictVariants={prefs.acceptDictVariants}
          onStartMistakes={startMistakes}
          onStartRandomChar={() => {
            navigateInternal({ page: "random" });
            startRandom("char");
          }}
          onStartRuleDrill={startRuleDrill}
          onGoPractice={() => {
            navigateInternal({ page: "practice", groupId });
            startPracticeCourse(groupId);
          }}
          onResetProgress={() => dispatch({ type: "reset-progress" })}
        />
      )}

      {page === "layout" && (
        <ShapeLayoutPage
          selectedKey={layoutKey}
          onSelectKey={(nextKey) => {
            setLayoutKey(nextKey);
            navigateInternal({ page: "layout", layoutKey: nextKey });
          }}
          prefs={prefs}
          onUpdatePrefs={updatePrefs}
          importedDict={importedDict}
          onDictChange={setImportedDict}
          onPracticeGroup={(targetGroupId) => {
            navigateInternal({ page: "practice", groupId: targetGroupId });
            startPracticeCourse(targetGroupId);
          }}
          onPracticeCustomChars={startCustomChars}
        />
      )}
    </>
  );
}

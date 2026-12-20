"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Save,
} from "lucide-react";
import {
  ExamSetupScreen,
  type StartExamConfig,
} from "@/components/exam/ExamSetupScreen";
import { QuestionPalette } from "@/components/exam/QuestionPalette";
import { SplitScreen } from "@/components/exam/SplitScreen";
import {
  PART_LABELS,
  type ExamMode,
  type ToeicQuestionGroup,
  type ToeicTestDetail,
} from "@/types/toeic";

interface ExamDraft {
  mode: ExamMode;
  selectedParts: number[];
  timeLimitMinutes: number | null;
  instantCheck: boolean;
  currentGroupIndex: number;
  userAnswers: Record<string, string>;
  flaggedIds: string[];
  checkedGroupIds: string[];
  passageHighlights: Record<string, string>;
  elapsedSeconds: number;
  savedAt: string;
}

interface ExamRoomClientProps {
  test: ToeicTestDetail;
  allGroups: ToeicQuestionGroup[];
}

function getDraftKey(testId: string): string {
  return `toeic_draft_${testId}`;
}

export function ExamRoomClient({ test, allGroups }: ExamRoomClientProps) {
  const router = useRouter();
  const draftKey = getDraftKey(test.id);

  const [hasStarted, setHasStarted] = useState(false);
  const [savedDraft, setSavedDraft] = useState<ExamDraft | null>(null);

  const [mode, setMode] = useState<ExamMode>("full_test");
  const [selectedParts, setSelectedParts] = useState<number[]>([]);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | null>(120);
  const [instantCheck, setInstantCheck] = useState<boolean>(false);

  const [currentGroupIndex, setCurrentGroupIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [checkedGroupIds, setCheckedGroupIds] = useState<Set<string>>(
    () => new Set()
  );
  const [passageHighlights, setPassageHighlights] = useState<
    Record<string, string>
  >({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);

  // Load any existing draft from localStorage after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(draftKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as ExamDraft;
        if (
          parsed &&
          Array.isArray(parsed.selectedParts) &&
          parsed.selectedParts.length > 0 &&
          typeof parsed.userAnswers === "object"
        ) {
          setSavedDraft(parsed);
        }
      } catch {
        // Ignore corrupted draft
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [draftKey]);

  const activeGroups = useMemo(() => {
    const partSet = new Set(selectedParts);
    return allGroups.filter((g) => partSet.has(g.part_number));
  }, [allGroups, selectedParts]);

  const safeGroupIndex = Math.min(
    Math.max(0, currentGroupIndex),
    Math.max(0, activeGroups.length - 1)
  );
  const currentGroup = activeGroups[safeGroupIndex];

  // Auto-save draft to localStorage whenever exam state changes
  useEffect(() => {
    if (!hasStarted || isSubmitting) return;
    const draft: ExamDraft = {
      mode,
      selectedParts,
      timeLimitMinutes,
      instantCheck,
      currentGroupIndex: safeGroupIndex,
      userAnswers,
      flaggedIds: Array.from(flaggedIds),
      checkedGroupIds: Array.from(checkedGroupIds),
      passageHighlights,
      elapsedSeconds,
      savedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Ignore quota errors
    }
  }, [
    hasStarted,
    isSubmitting,
    draftKey,
    mode,
    selectedParts,
    timeLimitMinutes,
    instantCheck,
    safeGroupIndex,
    userAnswers,
    flaggedIds,
    checkedGroupIds,
    passageHighlights,
    elapsedSeconds,
  ]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testId: test.id,
          mode,
          selectedParts,
          userAnswers,
          durationSeconds: elapsedSeconds,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        attemptId?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.attemptId) {
        setSubmitError(
          payload?.error || "Không thể nộp bài lúc này. Vui lòng thử lại."
        );
        setIsSubmitting(false);
        return;
      }

      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore storage errors
      }

      router.push(`/result/${payload.attemptId}`);
      router.refresh();
    } catch {
      setSubmitError("Mất kết nối tới máy chủ khi nộp bài. Vui lòng thử lại.");
      setIsSubmitting(false);
    }
  }, [
    isSubmitting,
    test.id,
    mode,
    selectedParts,
    userAnswers,
    elapsedSeconds,
    draftKey,
    router,
  ]);

  // Timer tick (counts elapsedSeconds up; triggers auto-submit when countdown hits 0)
  useEffect(() => {
    if (!hasStarted || isSubmitting) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasStarted, isSubmitting]);

  const isCountdown = timeLimitMinutes !== null;
  const totalLimitSeconds = isCountdown ? timeLimitMinutes * 60 : 0;
  const displayedTimerSeconds = isCountdown
    ? Math.max(0, totalLimitSeconds - elapsedSeconds)
    : elapsedSeconds;

  useEffect(() => {
    if (
      hasStarted &&
      isCountdown &&
      displayedTimerSeconds === 0 &&
      !autoSubmittedRef.current &&
      !isSubmitting
    ) {
      autoSubmittedRef.current = true;
      void handleSubmit();
    }
  }, [
    hasStarted,
    isCountdown,
    displayedTimerSeconds,
    isSubmitting,
    handleSubmit,
  ]);

  function handleStartExam(config: StartExamConfig) {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    autoSubmittedRef.current = false;
    setSavedDraft(null);
    setMode(config.mode);
    setSelectedParts(config.selectedParts);
    setTimeLimitMinutes(config.timeLimitMinutes);
    setInstantCheck(config.instantCheck);
    setCurrentGroupIndex(0);
    setUserAnswers({});
    setFlaggedIds(new Set());
    setCheckedGroupIds(new Set());
    setPassageHighlights({});
    setElapsedSeconds(0);
    setSubmitError(null);
    setHasStarted(true);
  }

  function handleResumeDraft() {
    if (!savedDraft) return;
    autoSubmittedRef.current = false;
    setMode(savedDraft.mode);
    setSelectedParts(savedDraft.selectedParts);
    setTimeLimitMinutes(savedDraft.timeLimitMinutes);
    setInstantCheck(savedDraft.instantCheck);
    setCurrentGroupIndex(savedDraft.currentGroupIndex);
    setUserAnswers(savedDraft.userAnswers ?? {});
    setFlaggedIds(new Set(savedDraft.flaggedIds ?? []));
    setCheckedGroupIds(new Set(savedDraft.checkedGroupIds ?? []));
    setPassageHighlights(savedDraft.passageHighlights ?? {});
    setElapsedSeconds(savedDraft.elapsedSeconds ?? 0);
    setSubmitError(null);
    setHasStarted(true);
  }

  function handleDiscardDraft() {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    setSavedDraft(null);
  }

  function handleSelectAnswer(questionId: string, optionKey: string) {
    setUserAnswers((prev) => ({
      ...prev,
      [questionId]: optionKey,
    }));
  }

  function handleToggleFlag(questionId: string) {
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  }

  function handleCheckGroup(groupId: string) {
    setCheckedGroupIds((prev) => {
      const next = new Set(prev);
      next.add(groupId);
      return next;
    });
  }

  function handlePassageHtmlChange(groupId: string, nextHtml: string) {
    setPassageHighlights((prev) => ({
      ...prev,
      [groupId]: nextHtml,
    }));
  }

  function handleJumpToQuestion(groupIndex: number, questionId: string) {
    setCurrentGroupIndex(groupIndex);
    window.setTimeout(() => {
      const el = document.getElementById(`question-${questionId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }

  if (!hasStarted) {
    return (
      <ExamSetupScreen
        test={test}
        allGroups={allGroups}
        draftSummary={
          savedDraft
            ? {
                mode: savedDraft.mode,
                answeredCount: Object.keys(savedDraft.userAnswers ?? {}).length,
                savedAt: savedDraft.savedAt,
              }
            : null
        }
        onResumeDraft={handleResumeDraft}
        onDiscardDraft={handleDiscardDraft}
        onStartExam={handleStartExam}
      />
    );
  }

  if (!currentGroup) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <p className="text-base font-semibold text-slate-800">
          Không có câu hỏi nào cho các Part đã chọn.
        </p>
        <button
          type="button"
          onClick={() => setHasStarted(false)}
          className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Quay lại màn hình chọn chế độ
        </button>
      </div>
    );
  }

  const hasPrevGroup = safeGroupIndex > 0;
  const hasNextGroup = safeGroupIndex < activeGroups.length - 1;
  const currentPassageHtml =
    passageHighlights[currentGroup.id] ?? currentGroup.passage_html ?? "";

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sticky Top Exam Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Kho đề</span>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {test.title}
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-blue-700">
                  {PART_LABELS[currentGroup.part_number] ??
                    `Part ${currentGroup.part_number}`}
                </span>
                <span>•</span>
                <span>
                  Nhóm {safeGroupIndex + 1}/{activeGroups.length}
                </span>
                <span className="hidden items-center gap-1 text-emerald-700 sm:inline-flex">
                  <Save className="h-3 w-3" />
                  Tự động lưu
                </span>
              </div>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              mode === "full_test"
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
            }`}
          >
            {mode === "full_test" ? "Thi thật" : "Luyện tập"}
          </span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-24 sm:px-6 lg:pb-8">
        {submitError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Active Question Group Area */}
          <div className="min-w-0 flex-1">
            <SplitScreen
              group={currentGroup}
              mode={mode}
              instantCheck={instantCheck}
              isGroupChecked={checkedGroupIds.has(currentGroup.id)}
              onCheckGroup={() => handleCheckGroup(currentGroup.id)}
              userAnswers={userAnswers}
              flaggedIds={flaggedIds}
              onSelectAnswer={handleSelectAnswer}
              onToggleFlag={handleToggleFlag}
              passageHtml={currentPassageHtml}
              onPassageHtmlChange={(nextHtml) =>
                handlePassageHtmlChange(currentGroup.id, nextHtml)
              }
            />

            {/* Group Navigation Bar */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={!hasPrevGroup}
                onClick={() => {
                  setCurrentGroupIndex((prev) => Math.max(0, prev - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Nhóm trước</span>
              </button>

              <span className="text-xs font-medium text-slate-500">
                Nhóm {safeGroupIndex + 1} / {activeGroups.length}
              </span>

              <button
                type="button"
                disabled={!hasNextGroup}
                onClick={() => {
                  setCurrentGroupIndex((prev) =>
                    Math.min(activeGroups.length - 1, prev + 1)
                  );
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Nhóm tiếp theo</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right Sidebar Question Palette */}
          <QuestionPalette
            groups={activeGroups}
            currentGroupIndex={safeGroupIndex}
            userAnswers={userAnswers}
            flaggedIds={flaggedIds}
            timerSeconds={displayedTimerSeconds}
            isCountdown={isCountdown}
            isSubmitting={isSubmitting}
            onJumpToQuestion={handleJumpToQuestion}
            onConfirmSubmit={() => void handleSubmit()}
          />
        </div>
      </main>
    </div>
  );
}

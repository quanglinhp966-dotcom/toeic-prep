"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  Flag,
  Grid,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { formatDuration } from "@/lib/ets-scoring";
import { PART_SHORT_LABELS, type ToeicQuestionGroup } from "@/types/toeic";

interface QuestionPaletteProps {
  groups: ToeicQuestionGroup[];
  currentGroupIndex: number;
  userAnswers: Record<string, string>;
  flaggedIds: Set<string>;
  timerSeconds: number;
  isCountdown: boolean;
  isSubmitting: boolean;
  onJumpToQuestion: (groupIndex: number, questionId: string) => void;
  onConfirmSubmit: () => void;
}

export function QuestionPalette({
  groups,
  currentGroupIndex,
  userAnswers,
  flaggedIds,
  timerSeconds,
  isCountdown,
  isSubmitting,
  onJumpToQuestion,
  onConfirmSubmit,
}: QuestionPaletteProps) {
  const [showModal, setShowModal] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const totalQuestions = groups.reduce((sum, g) => sum + g.questions.length, 0);
  const answeredCount = groups.reduce(
    (sum, g) =>
      sum + g.questions.filter((q) => Boolean(userAnswers[q.id])).length,
    0
  );
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);
  const flaggedCount = groups.reduce(
    (sum, g) => sum + g.questions.filter((q) => flaggedIds.has(q.id)).length,
    0
  );

  // Group indices by part number
  const partsWithQuestions = new Map<
    number,
    Array<{ groupIndex: number; questionId: string; questionNumber: number }>
  >();

  groups.forEach((group, groupIndex) => {
    const existing = partsWithQuestions.get(group.part_number) ?? [];
    for (const q of group.questions) {
      existing.push({
        groupIndex,
        questionId: q.id,
        questionNumber: q.question_number,
      });
    }
    partsWithQuestions.set(group.part_number, existing);
  });

  const sortedParts = Array.from(partsWithQuestions.entries()).sort(
    (a, b) => a[0] - b[0]
  );

  const isTimeLow = isCountdown && timerSeconds > 0 && timerSeconds <= 300;
  const isTimeCritical = isCountdown && timerSeconds <= 60;

  const paletteContent = (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      {/* Timer Box */}
      <div
        className={`mb-4 rounded-xl border px-3.5 py-3 text-center ${
          isTimeCritical
            ? "border-red-300 bg-red-50 text-red-700"
            : isTimeLow
              ? "border-amber-300 bg-amber-50 text-amber-800"
              : "border-blue-200 bg-blue-50/70 text-blue-900"
        }`}
      >
        <div className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-80">
          <Clock className="h-3.5 w-3.5" />
          <span>{isCountdown ? "Thời gian còn lại" : "Thời gian đã làm"}</span>
        </div>
        <div className="font-mono text-2xl font-bold tracking-wider">
          {formatDuration(timerSeconds)}
        </div>
      </div>

      {/* Progress Summary */}
      <div className="mb-3 grid grid-cols-3 gap-1.5 text-center text-[11px]">
        <div className="rounded-lg bg-blue-50 px-2 py-1.5 text-blue-800">
          <span className="block text-sm font-bold">{answeredCount}</span>
          <span>Đã làm</span>
        </div>
        <div className="rounded-lg bg-slate-100 px-2 py-1.5 text-slate-700">
          <span className="block text-sm font-bold">{unansweredCount}</span>
          <span>Chưa làm</span>
        </div>
        <div className="rounded-lg bg-amber-50 px-2 py-1.5 text-amber-800">
          <span className="block text-sm font-bold">{flaggedCount}</span>
          <span>Cắm cờ</span>
        </div>
      </div>

      {/* Legend */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 pb-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white" />
          Chưa làm
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
          Đã làm
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border-2 border-amber-400 bg-amber-100" />
          Cắm cờ
        </span>
      </div>

      {/* Question Numbers Grid */}
      <div className="flex-1 space-y-4 overflow-y-auto pr-0.5 max-h-[50vh] lg:max-h-[calc(100vh-380px)]">
        {sortedParts.map(([partNum, items]) => (
          <div key={partNum}>
            <div className="mb-1.5 text-xs font-bold text-slate-700">
              {PART_SHORT_LABELS[partNum] ?? `Part ${partNum}`}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {items.map((item) => {
                const isAnswered = Boolean(userAnswers[item.questionId]);
                const isFlagged = flaggedIds.has(item.questionId);
                const isInCurrentGroup = item.groupIndex === currentGroupIndex;

                let cellClass =
                  "border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50";
                if (isAnswered) {
                  cellClass =
                    "border-blue-600 bg-blue-600 text-white hover:bg-blue-700";
                }
                if (isFlagged && !isAnswered) {
                  cellClass =
                    "border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100";
                }

                return (
                  <button
                    key={item.questionId}
                    type="button"
                    onClick={() => {
                      onJumpToQuestion(item.groupIndex, item.questionId);
                      setMobileOpen(false);
                    }}
                    className={`relative flex h-8 items-center justify-center rounded-lg border text-xs font-semibold transition-all ${cellClass} ${
                      isInCurrentGroup
                        ? "ring-2 ring-blue-400/70 ring-offset-1"
                        : ""
                    }`}
                  >
                    {item.questionNumber}
                    {isFlagged && (
                      <Flag className="absolute -top-1 -right-1 h-3 w-3 fill-amber-500 text-amber-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Submit Button */}
      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => setShowModal(true)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Đang chấm bài...</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            <span>Nộp bài</span>
          </>
        )}
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:sticky lg:top-[76px] lg:block lg:h-fit lg:w-[272px] lg:shrink-0">
        {paletteContent}
      </aside>

      {/* Mobile Floating Toggle Bar */}
      <div className="fixed right-4 bottom-4 z-30 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-blue-700"
        >
          <Grid className="h-4 w-4" />
          <span>
            {answeredCount}/{totalQuestions} câu
          </span>
          <span className="font-mono text-xs opacity-90">
            ({formatDuration(timerSeconds)})
          </span>
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 p-3 lg:hidden">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-2 shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Đóng bảng câu hỏi"
              className="absolute top-3 right-3 z-10 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            {paletteContent}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  unansweredCount > 0
                    ? "bg-amber-100 text-amber-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                {unansweredCount > 0 ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Xác nhận nộp bài?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  {unansweredCount > 0 ? (
                    <>
                      Bạn vẫn còn{" "}
                      <strong className="font-bold text-red-600">
                        {unansweredCount} câu chưa làm
                      </strong>
                      . Sau khi nộp sẽ không thể sửa đáp án.
                    </>
                  ) : (
                    "Bạn đã hoàn thành tất cả câu hỏi. Bạn có chắc muốn nộp bài để xem điểm ngay?"
                  )}
                </p>
              </div>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
              <div>
                <span className="block text-base font-bold text-blue-700">
                  {answeredCount}
                </span>
                <span className="text-slate-600">Đã trả lời</span>
              </div>
              <div>
                <span className="block text-base font-bold text-red-600">
                  {unansweredCount}
                </span>
                <span className="text-slate-600">Bỏ qua</span>
              </div>
              <div>
                <span className="block text-base font-bold text-amber-600">
                  {flaggedCount}
                </span>
                <span className="text-slate-600">Cắm cờ</span>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setShowModal(false);
                  onConfirmSubmit();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>Xác nhận nộp bài</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

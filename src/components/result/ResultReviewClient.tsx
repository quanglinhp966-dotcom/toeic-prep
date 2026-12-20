"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Headphones,
  Languages,
  Lightbulb,
  MinusCircle,
  RotateCcw,
  Tag,
  Trophy,
  XCircle,
} from "lucide-react";
import { AudioPlayer } from "@/components/exam/AudioPlayer";
import { AiTutorDrawer } from "@/components/result/AiTutorDrawer";
import { QuickVocabSelection } from "@/components/result/QuickVocabSelection";
import { formatDuration } from "@/lib/ets-scoring";
import { getTagLabelVi } from "@/lib/tag-labels";
import {
  getUserAnswer,
  PART_LABELS,
  PART_SHORT_LABELS,
  type ScoreBreakdown,
  type ToeicQuestionGroup,
  type ToeicTestDetail,
  type UserAttemptDetail,
} from "@/types/toeic";
import type { TutorChatMessage, TutorQuestionContext } from "@/types/vocab";

interface ResultReviewClientProps {
  attempt: UserAttemptDetail;
  test: ToeicTestDetail;
  groups: ToeicQuestionGroup[];
  breakdown: ScoreBreakdown;
}

type StatusFilter = "all" | "wrong" | "correct" | "unanswered";

function formatDateVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ResultReviewClient({
  attempt,
  test,
  groups,
  breakdown,
}: ResultReviewClientProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [partFilter, setPartFilter] = useState<number | "all">("all");

  // Track toggled panels by ID
  const [openTranscripts, setOpenTranscripts] = useState<Set<string>>(
    () => new Set()
  );
  const [openTranslations, setOpenTranslations] = useState<Set<string>>(
    () => new Set()
  );
  const [openExplanations, setOpenExplanations] = useState<Set<string>>(
    () => new Set()
  );

  // AI Tutor Drawer state
  const [activeTutorCtx, setActiveTutorCtx] =
    useState<TutorQuestionContext | null>(null);
  const [tutorHistory, setTutorHistory] = useState<
    Record<string, TutorChatMessage[]>
  >({});

  const availableParts = useMemo(() => {
    const s = new Set<number>();
    for (const g of groups) s.add(g.part_number);
    return Array.from(s).sort((a, b) => a - b);
  }, [groups]);

  const filteredGroups = useMemo(() => {
    return groups
      .filter((g) => partFilter === "all" || g.part_number === partFilter)
      .map((group) => {
        const matchingQuestions = group.questions.filter((q) => {
          const selected = getUserAnswer(attempt.user_answers, q);
          const expected = (q.correct_answer || "").trim().toUpperCase();
          if (statusFilter === "correct") return selected === expected;
          if (statusFilter === "wrong")
            return Boolean(selected && selected !== expected);
          if (statusFilter === "unanswered") return !selected;
          return true;
        });

        return {
          ...group,
          questions: matchingQuestions,
        };
      })
      .filter((g) => g.questions.length > 0);
  }, [groups, attempt.user_answers, partFilter, statusFilter]);

  function toggleSet(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const isFullTest = attempt.mode === "full_test";
  const displayedTotalScore =
    attempt.total_score > 0 ? attempt.total_score : breakdown.totalScore;
  const displayedListeningScore =
    attempt.listening_score > 0 || breakdown.listeningTotal === 0
      ? attempt.listening_score
      : breakdown.listeningScore;
  const displayedReadingScore =
    attempt.reading_score > 0 || breakdown.readingTotal === 0
      ? attempt.reading_score
      : breakdown.readingScore;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Top Bar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay về kho đề</span>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                Kết quả: {test.title}
              </h1>
              <p className="text-xs text-slate-500">
                {isFullTest ? "Thi thật (Full Test)" : "Luyện tập (Practice)"} •{" "}
                Hoàn thành lúc {formatDateVi(attempt.completed_at)}
              </p>
            </div>
          </div>

          <Link
            href={`/test/${test.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Làm lại đề này</span>
          </Link>
        </div>
      </div>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        {/* Overview Score Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            {/* Total Score */}
            <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-6 text-center text-white shadow-sm">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-100">
                <Trophy className="h-4 w-4" />
                <span>Tổng điểm</span>
              </div>
              <div className="text-5xl font-extrabold tracking-tight">
                {displayedTotalScore}
              </div>
              <div className="mt-1 text-xs text-blue-100">/ 990 điểm ETS</div>
              {breakdown.isEstimated && (
                <span className="mt-2.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-blue-50">
                  Ước lượng từ tỷ lệ % câu đúng
                </span>
              )}
            </div>

            {/* Listening Score */}
            <div className="flex flex-col justify-between rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-900">
                  <Headphones className="h-4 w-4 text-blue-600" />
                  Listening (Part 1–4)
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                  {breakdown.listeningCorrect}/{breakdown.listeningTotal} câu
                </span>
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-blue-700">
                  {displayedListeningScore}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / 495
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-blue-100">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{
                    width: `${
                      breakdown.listeningTotal > 0
                        ? Math.round(
                            (breakdown.listeningCorrect /
                              breakdown.listeningTotal) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* Reading Score */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-900">
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  Reading (Part 5–7)
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  {breakdown.readingCorrect}/{breakdown.readingTotal} câu
                </span>
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-emerald-700">
                  {displayedReadingScore}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / 495
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-100">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{
                    width: `${
                      breakdown.readingTotal > 0
                        ? Math.round(
                            (breakdown.readingCorrect /
                              breakdown.readingTotal) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Correct / Wrong / Unanswered / Duration Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-xl font-bold text-emerald-800">
                  {breakdown.correctCount}
                </p>
                <p className="text-xs font-medium text-emerald-700">Trả lời đúng</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-red-200/70 bg-red-50/50 p-3.5">
              <XCircle className="h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="text-xl font-bold text-red-800">
                  {breakdown.wrongCount}
                </p>
                <p className="text-xs font-medium text-red-700">Trả lời sai</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <MinusCircle className="h-5 w-5 shrink-0 text-slate-500" />
              <div>
                <p className="text-xl font-bold text-slate-800">
                  {breakdown.unansweredCount}
                </p>
                <p className="text-xs font-medium text-slate-600">Bỏ qua</p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-blue-200/70 bg-blue-50/50 p-3.5">
              <Clock className="h-5 w-5 shrink-0 text-blue-600" />
              <div>
                <p className="font-mono text-xl font-bold text-blue-800">
                  {formatDuration(attempt.duration_seconds)}
                </p>
                <p className="text-xs font-medium text-blue-700">
                  Thời gian làm
                </p>
              </div>
            </div>
          </div>

          {/* Per-Part Accuracy Table */}
          {breakdown.partStats.length > 0 && (
            <div className="mt-6">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                Thống kê độ chính xác theo từng Part
              </h2>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Phần thi</th>
                        <th className="px-3 py-2.5 text-center">Đúng</th>
                        <th className="px-3 py-2.5 text-center">Sai</th>
                        <th className="px-3 py-2.5 text-center">Bỏ qua</th>
                        <th className="px-4 py-2.5">Tỷ lệ chính xác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {breakdown.partStats.map((stat) => (
                        <tr key={stat.partNumber} className="bg-white">
                          <td className="px-4 py-2.5 font-semibold text-slate-800">
                            {PART_LABELS[stat.partNumber] ??
                              `Part ${stat.partNumber}`}
                          </td>
                          <td className="px-3 py-2.5 text-center font-semibold text-emerald-700">
                            {stat.correct}
                          </td>
                          <td className="px-3 py-2.5 text-center font-semibold text-red-600">
                            {stat.wrong}
                          </td>
                          <td className="px-3 py-2.5 text-center text-slate-500">
                            {stat.unanswered}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-3">
                              <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100 sm:w-40">
                                <div
                                  className={`h-full rounded-full ${
                                    stat.accuracyPercent >= 80
                                      ? "bg-emerald-500"
                                      : stat.accuracyPercent >= 50
                                        ? "bg-blue-500"
                                        : "bg-amber-500"
                                  }`}
                                  style={{ width: `${stat.accuracyPercent}%` }}
                                />
                              </div>
                              <span className="w-12 text-xs font-bold text-slate-700">
                                {stat.accuracyPercent}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay về kho đề</span>
            </Link>
            <Link
              href={`/test/${test.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Làm lại đề này</span>
            </Link>
          </div>
        </section>

        {/* Detailed Review Section */}
        <section aria-labelledby="review-heading" className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="review-heading"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              Xem lại đáp án & giải thích chi tiết
            </h2>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `Tất cả (${breakdown.totalQuestions})` },
                  { id: "wrong", label: `Chỉ câu sai (${breakdown.wrongCount})` },
                  {
                    id: "correct",
                    label: `Chỉ câu đúng (${breakdown.correctCount})`,
                  },
                  {
                    id: "unanswered",
                    label: `Bỏ qua (${breakdown.unansweredCount})`,
                  },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPartFilter("all")}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  partFilter === "all"
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Tất cả Part
              </button>
              {availableParts.map((partNum) => (
                <button
                  key={partNum}
                  type="button"
                  onClick={() => setPartFilter(partNum)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    partFilter === partNum
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {PART_SHORT_LABELS[partNum] ?? `Part ${partNum}`}
                </button>
              ))}
            </div>
          </div>

          {/* Filtered Groups (wrapped with Quick Vocab AI selection) */}
          <QuickVocabSelection>
          {filteredGroups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                Không có câu hỏi nào khớp với bộ lọc hiện tại.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredGroups.map((group) => {
                const isTranscriptOpen = openTranscripts.has(group.id);
                const isTranslationOpen = openTranslations.has(group.id);

                return (
                  <article
                    key={group.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-200/70 ring-inset">
                        {PART_LABELS[group.part_number] ??
                          `Part ${group.part_number}`}
                      </span>

                      <div className="flex flex-wrap gap-2">
                        {group.transcript && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleSet(setOpenTranscripts, group.id)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              isTranscriptOpen
                                ? "border-blue-300 bg-blue-50 text-blue-800"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <BookOpenText className="h-3.5 w-3.5" />
                            <span>Transcript</span>
                            {isTranscriptOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        {group.translation_vi && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleSet(setOpenTranslations, group.id)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              isTranslationOpen
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <Languages className="h-3.5 w-3.5" />
                            <span>Bản dịch tiếng Việt</span>
                            {isTranslationOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Audio Player (full controls) */}
                    {group.audio_url && (
                      <AudioPlayer
                        src={group.audio_url}
                        locked={false}
                        label={`Audio ${PART_SHORT_LABELS[group.part_number] ?? `Part ${group.part_number}`}`}
                      />
                    )}

                    {/* Group Images */}
                    {group.image_urls.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {group.image_urls.map((url, idx) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={`${group.id}-img-${idx}`}
                            src={url}
                            alt={`Hình minh họa ${idx + 1}`}
                            className="max-h-72 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
                          />
                        ))}
                      </div>
                    )}

                    {/* Passage HTML */}
                    {group.passage_html && (
                      <div
                        className="toeic-passage rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                        dangerouslySetInnerHTML={{ __html: group.passage_html }}
                      />
                    )}

                    {/* Collapsible Transcript */}
                    {isTranscriptOpen && group.transcript && (
                      <div className="rounded-xl border border-blue-200/70 bg-blue-50/40 p-4">
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-blue-800">
                          Transcript
                        </p>
                        <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">
                          {group.transcript}
                        </p>
                      </div>
                    )}

                    {/* Collapsible Translation */}
                    {isTranslationOpen && group.translation_vi && (
                      <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                          Bản dịch tiếng Việt
                        </p>
                        <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">
                          {group.translation_vi}
                        </p>
                      </div>
                    )}

                    {/* Questions */}
                    <div className="space-y-4">
                      {group.questions.map((question) => {
                        const selected = getUserAnswer(
                          attempt.user_answers,
                          question
                        );
                        const expected = (question.correct_answer || "")
                          .trim()
                          .toUpperCase();
                        const isCorrect = selected === expected;
                        const isUnanswered = !selected;
                        const isExpOpen = openExplanations.has(question.id);
                        const optionEntries = Object.entries(
                          question.options ?? {}
                        ).sort(([a], [b]) => a.localeCompare(b));

                        return (
                          <div
                            key={question.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                          >
                            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg px-2 text-xs font-bold text-white ${
                                    isCorrect
                                      ? "bg-emerald-600"
                                      : isUnanswered
                                        ? "bg-slate-500"
                                        : "bg-red-600"
                                  }`}
                                >
                                  {question.question_number}
                                </span>
                                <div>
                                  {question.content && (
                                    <p className="text-sm font-semibold text-slate-900">
                                      {question.content}
                                    </p>
                                  )}
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                    {isCorrect ? (
                                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Bạn chọn đúng ({selected})
                                      </span>
                                    ) : isUnanswered ? (
                                      <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                                        <MinusCircle className="h-3.5 w-3.5" />
                                        Bỏ qua — Đáp án đúng:{" "}
                                        <strong className="text-emerald-700">
                                          {expected}
                                        </strong>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                        <XCircle className="h-3.5 w-3.5" />
                                        Bạn chọn {selected} — Đáp án đúng:{" "}
                                        <strong className="text-emerald-700">
                                          {expected}
                                        </strong>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Tags */}
                              {question.tags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {question.tags.map((tag) => (
                                    <span
                                      key={tag}
                                      title={tag}
                                      className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200"
                                    >
                                      <Tag className="h-3 w-3 text-blue-500" />
                                      {getTagLabelVi(tag)}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Options */}
                            <div className="grid gap-2 sm:grid-cols-2">
                              {optionEntries.map(([key, value]) => {
                                const optKey = key.trim().toUpperCase();
                                const isRightOpt = optKey === expected;
                                const isUserOpt = optKey === selected;

                                let optClass =
                                  "border-slate-200 bg-white text-slate-600";
                                let badgeClass =
                                  "border-slate-300 bg-slate-50 text-slate-600";

                                if (isRightOpt) {
                                  optClass =
                                    "border-emerald-400 bg-emerald-50 text-emerald-950 font-medium";
                                  badgeClass =
                                    "border-emerald-600 bg-emerald-600 text-white";
                                } else if (isUserOpt && !isRightOpt) {
                                  optClass =
                                    "border-red-400 bg-red-50 text-red-950 font-medium";
                                  badgeClass =
                                    "border-red-600 bg-red-600 text-white";
                                }

                                return (
                                  <div
                                    key={optKey}
                                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs leading-relaxed ${optClass}`}
                                  >
                                    <span
                                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${badgeClass}`}
                                    >
                                      {optKey}
                                    </span>
                                    <span className="flex-1 pt-0.5">
                                      {value}
                                    </span>
                                    {isRightOpt && (
                                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    )}
                                    {isUserOpt && !isRightOpt && (
                                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Toggleable Explanation & AI Tutor */}
                            <div className="mt-3">
                              <div className="flex flex-wrap items-center gap-2">
                                {question.explanation_vi && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSet(setOpenExplanations, question.id)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                                  >
                                    <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
                                    <span>
                                      {isExpOpen
                                        ? "Ẩn giải thích chi tiết"
                                        : "Xem giải thích chi tiết"}
                                    </span>
                                    {isExpOpen ? (
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveTutorCtx({
                                      questionId: question.id,
                                      questionNumber: question.question_number,
                                      partNumber: group.part_number,
                                      passageHtml: group.passage_html,
                                      transcript: group.transcript,
                                      content: question.content,
                                      options: question.options ?? {},
                                      userAnswer: selected ?? null,
                                      correctAnswer: expected,
                                      explanationVi: question.explanation_vi,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                  <Bot className="h-3.5 w-3.5" />
                                  <span>Hỏi Gia sư AI</span>
                                </button>
                              </div>

                              {question.explanation_vi && isExpOpen && (
                                <div className="mt-2 rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5 text-sm leading-relaxed text-slate-800">
                                  {question.explanation_vi}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          </QuickVocabSelection>
        </section>
      </main>

      <AiTutorDrawer
        questionContext={activeTutorCtx}
        messages={
          activeTutorCtx ? (tutorHistory[activeTutorCtx.questionId] ?? []) : []
        }
        onMessagesChange={(questionId, nextMessages) =>
          setTutorHistory((prev) => ({ ...prev, [questionId]: nextMessages }))
        }
        onClose={() => setActiveTutorCtx(null)}
      />
    </div>
  );
}

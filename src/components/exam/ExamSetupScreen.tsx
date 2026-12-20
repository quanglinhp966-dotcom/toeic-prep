"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Headphones,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { formatTestTypeLabel } from "@/lib/ets-scoring";
import {
  PART_LABELS,
  type ExamMode,
  type ToeicQuestionGroup,
  type ToeicTestDetail,
} from "@/types/toeic";

export interface StartExamConfig {
  mode: ExamMode;
  selectedParts: number[];
  timeLimitMinutes: number | null; // null = unlimited
  instantCheck: boolean;
}

interface DraftSummary {
  mode: ExamMode;
  answeredCount: number;
  savedAt: string;
}

interface ExamSetupScreenProps {
  test: ToeicTestDetail;
  allGroups: ToeicQuestionGroup[];
  draftSummary: DraftSummary | null;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onStartExam: (config: StartExamConfig) => void;
}

export function ExamSetupScreen({
  test,
  allGroups,
  draftSummary,
  onResumeDraft,
  onDiscardDraft,
  onStartExam,
}: ExamSetupScreenProps) {
  const partCounts = new Map<number, number>();
  let totalQuestions = 0;

  for (const g of allGroups) {
    partCounts.set(
      g.part_number,
      (partCounts.get(g.part_number) ?? 0) + g.questions.length
    );
    totalQuestions += g.questions.length;
  }

  const availableParts = Array.from(partCounts.keys()).sort((a, b) => a - b);
  const suggestedFullMinutes =
    totalQuestions < 50 ? Math.max(10, Math.round(totalQuestions * 1)) : 120;

  const [mode, setMode] = useState<ExamMode>("full_test");
  const [selectedParts, setSelectedParts] = useState<number[]>(availableParts);
  const [fullTestMinutes, setFullTestMinutes] = useState<number>(
    totalQuestions < 50 ? suggestedFullMinutes : 120
  );
  const [practiceMinutes, setPracticeMinutes] = useState<number | null>(null);
  const [instantCheck, setInstantCheck] = useState<boolean>(true);

  const selectedPracticeCount = selectedParts.reduce(
    (sum, part) => sum + (partCounts.get(part) ?? 0),
    0
  );

  function togglePart(partNum: number) {
    setSelectedParts((prev) =>
      prev.includes(partNum)
        ? prev.filter((p) => p !== partNum)
        : [...prev, partNum].sort((a, b) => a - b)
    );
  }

  function handleStart() {
    if (mode === "full_test") {
      onStartExam({
        mode: "full_test",
        selectedParts: availableParts,
        timeLimitMinutes: fullTestMinutes,
        instantCheck: false,
      });
      return;
    }

    if (selectedParts.length === 0) return;
    onStartExam({
      mode: "practice",
      selectedParts,
      timeLimitMinutes: practiceMinutes,
      instantCheck,
    });
  }

  const fullTimeOptions = Array.from(
    new Set(
      totalQuestions < 50
        ? [suggestedFullMinutes, 15, 20, 30, 60, 120]
        : [120, 90, 60]
    )
  ).sort((a, b) => a - b);

  const practiceTimeOptions: Array<{ value: number | null; label: string }> = [
    { value: null, label: "Không giới hạn" },
    { value: 15, label: "15 phút" },
    { value: 30, label: "30 phút" },
    { value: 45, label: "45 phút" },
    { value: 60, label: "60 phút" },
    { value: 120, label: "120 phút" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay về kho đề</span>
        </Link>

        {/* Test Header Card */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200/70 ring-inset">
              {formatTestTypeLabel(test.test_type)}
            </span>
            {test.year && (
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                Năm {test.year}
              </span>
            )}
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              {totalQuestions} câu hỏi • {availableParts.length} Part
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {test.title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Chọn chế độ làm bài phù hợp trước khi bắt đầu. Bài làm sẽ được tự động lưu tạm vào trình duyệt.
          </p>
        </div>

        {/* Resume Draft Banner */}
        {draftSummary && (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-amber-900">
                Phát hiện bài làm đang dang dở!
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Chế độ:{" "}
                <strong>
                  {draftSummary.mode === "full_test" ? "Thi thật" : "Luyện tập"}
                </strong>{" "}
                • Đã trả lời <strong>{draftSummary.answeredCount}</strong> câu •
                Lưu lúc{" "}
                {new Date(draftSummary.savedAt).toLocaleString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  day: "2-digit",
                  month: "2-digit",
                })}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onDiscardDraft}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Làm lại từ đầu</span>
              </button>
              <button
                type="button"
                onClick={onResumeDraft}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Tiếp tục bài làm dở</span>
              </button>
            </div>
          </div>
        )}

        {/* Mode Selection Cards */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("full_test")}
            className={`flex flex-col rounded-2xl border-2 p-5 text-left transition-all ${
              mode === "full_test"
                ? "border-blue-600 bg-blue-50/50 shadow-xs"
                : "border-slate-200 bg-white hover:border-blue-300"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  mode === "full_test"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <ShieldCheck className="h-5 w-5" />
              </div>
              {mode === "full_test" && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Thi thật (Full Test)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Mô phỏng phòng thi chuẩn ETS: làm toàn bộ các Part, đếm ngược thời gian,{" "}
              <strong>khóa thanh tua audio</strong> (chỉ cho nghe 1 lượt).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode("practice")}
            className={`flex flex-col rounded-2xl border-2 p-5 text-left transition-all ${
              mode === "practice"
                ? "border-blue-600 bg-blue-50/50 shadow-xs"
                : "border-slate-200 bg-white hover:border-blue-300"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  mode === "practice"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <BookOpen className="h-5 w-5" />
              </div>
              {mode === "practice" && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Luyện tập (Practice)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Tự do chọn từng Part, tùy chọn thời gian,{" "}
              <strong>tua & chỉnh tốc độ audio</strong>, và bật chế độ kiểm tra đáp án ngay từng nhóm.
            </p>
          </button>
        </div>

        {/* Mode Configuration Details */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {mode === "full_test" ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-blue-50/70 p-3.5 text-sm text-blue-900">
                <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <p>
                  Chế độ Thi thật bao gồm toàn bộ{" "}
                  <strong>{availableParts.length} Part</strong> ({totalQuestions}{" "}
                  câu hỏi). Thanh tua và tốc độ audio sẽ bị khóa.
                </p>
              </div>

              <div>
                <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <Clock className="h-4 w-4 text-blue-600" />
                  <span>Thời gian làm bài</span>
                </label>
                {totalQuestions < 50 && (
                  <p className="mb-2 text-xs text-slate-500">
                    Đề này có {totalQuestions} câu (&lt; 50 câu), hệ thống gợi ý{" "}
                    <strong>{suggestedFullMinutes} phút</strong> — bạn vẫn có thể chọn 120 phút hoặc mức khác.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {fullTimeOptions.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setFullTestMinutes(mins)}
                      className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                        fullTestMinutes === mins
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300"
                      }`}
                    >
                      {mins} phút
                      {mins === suggestedFullMinutes && totalQuestions < 50
                        ? " (Gợi ý)"
                        : mins === 120 && totalQuestions >= 50
                          ? " (Chuẩn ETS)"
                          : ""}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Part Selection */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-800">
                    Chọn phần muốn luyện ({selectedPracticeCount} câu)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedParts(
                        selectedParts.length === availableParts.length
                          ? []
                          : availableParts
                      )
                    }
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                  >
                    {selectedParts.length === availableParts.length
                      ? "Bỏ chọn tất cả"
                      : "Chọn tất cả"}
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {availableParts.map((partNum) => {
                    const checked = selectedParts.includes(partNum);
                    return (
                      <label
                        key={partNum}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                          checked
                            ? "border-blue-500 bg-blue-50/70 text-blue-950"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 font-medium">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePart(partNum)}
                            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                          />
                          {PART_LABELS[partNum] ?? `Part ${partNum}`}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
                          {partCounts.get(partNum) ?? 0} câu
                        </span>
                      </label>
                    );
                  })}
                </div>
                {selectedParts.length === 0 && (
                  <p className="mt-2 text-xs font-medium text-red-600">
                    Vui lòng chọn ít nhất 1 Part để bắt đầu.
                  </p>
                )}
              </div>

              {/* Practice Time Limit */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <Clock className="h-4 w-4 text-blue-600" />
                  <span>Giới hạn thời gian</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {practiceTimeOptions.map((opt) => {
                    const active = practiceMinutes === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setPracticeMinutes(opt.value)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Instant Check Toggle */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Kiểm tra đáp án & giải thích ngay từng nhóm
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Hiển thị nút kiểm tra ngay sau mỗi nhóm câu kèm Transcript, Bản dịch và giải thích AI.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={instantCheck}
                  onClick={() => setInstantCheck((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    instantCheck ? "bg-blue-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      instantCheck ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Start Action */}
        <button
          type="button"
          onClick={handleStart}
          disabled={mode === "practice" && selectedParts.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PlayCircle className="h-5 w-5" />
          <span>Bắt đầu làm bài</span>
        </button>
      </div>
    </div>
  );
}

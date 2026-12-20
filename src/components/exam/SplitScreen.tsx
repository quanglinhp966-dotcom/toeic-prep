"use client";

import { useState } from "react";
import {
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Languages,
  Sparkles,
  Tag,
  XCircle,
} from "lucide-react";
import { AudioPlayer } from "@/components/exam/AudioPlayer";
import { HighlightablePassage } from "@/components/exam/HighlightablePassage";
import { PART_LABELS, type ExamMode, type ToeicQuestionGroup } from "@/types/toeic";

interface SplitScreenProps {
  group: ToeicQuestionGroup;
  mode: ExamMode;
  instantCheck: boolean;
  isGroupChecked: boolean;
  onCheckGroup: () => void;
  userAnswers: Record<string, string>;
  flaggedIds: Set<string>;
  onSelectAnswer: (questionId: string, optionKey: string) => void;
  onToggleFlag: (questionId: string) => void;
  passageHtml: string;
  onPassageHtmlChange: (nextHtml: string) => void;
}

export function SplitScreen({
  group,
  mode,
  instantCheck,
  isGroupChecked,
  onCheckGroup,
  userAnswers,
  flaggedIds,
  onSelectAnswer,
  onToggleFlag,
  passageHtml,
  onPassageHtmlChange,
}: SplitScreenProps) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);

  const isListening = group.part_number >= 1 && group.part_number <= 4;
  const isPart5 = group.part_number === 5;
  const isReadingPassage = group.part_number === 6 || group.part_number === 7;
  const hasImages = group.image_urls.length > 0;
  const revealAnswers = mode === "practice" && instantCheck && isGroupChecked;

  const canCheckNow =
    mode === "practice" &&
    instantCheck &&
    !isGroupChecked &&
    group.questions.length > 0;

  const questionsBlock = (
    <div className="space-y-4">
      {group.questions.map((question) => {
        const selected = userAnswers[question.id];
        const expected = (question.correct_answer || "").trim().toUpperCase();
        const isFlagged = flaggedIds.has(question.id);
        const optionEntries = Object.entries(question.options ?? {}).sort(
          ([a], [b]) => a.localeCompare(b)
        );
        const isCorrect = Boolean(selected && selected === expected);

        return (
          <div
            key={question.id}
            id={`question-${question.id}`}
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 px-2 text-xs font-bold text-white">
                  {question.question_number}
                </span>
                {question.content && (
                  <p className="pt-0.5 text-[15px] font-semibold leading-snug text-slate-900">
                    {question.content}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onToggleFlag(question.id)}
                title={isFlagged ? "Bỏ cắm cờ" : "Cắm cờ xem lại"}
                aria-label={isFlagged ? "Bỏ cắm cờ" : "Cắm cờ xem lại"}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                  isFlagged
                    ? "border-amber-300 bg-amber-50 text-amber-700"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-amber-600"
                }`}
              >
                <Flag
                  className={`h-3.5 w-3.5 ${isFlagged ? "fill-amber-500" : ""}`}
                />
                <span className="hidden sm:inline">
                  {isFlagged ? "Đã cắm cờ" : "Xem lại"}
                </span>
              </button>
            </div>

            <div className="space-y-2.5">
              {optionEntries.map(([key, value]) => {
                const optKey = key.trim().toUpperCase();
                const isSelected = selected === optKey;
                const isRightOption = optKey === expected;

                let optionClass =
                  "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40";
                let badgeClass =
                  "border-slate-300 bg-slate-50 text-slate-700";

                if (revealAnswers) {
                  if (isRightOption) {
                    optionClass =
                      "border-emerald-400 bg-emerald-50 text-emerald-950";
                    badgeClass =
                      "border-emerald-600 bg-emerald-600 text-white";
                  } else if (isSelected && !isRightOption) {
                    optionClass = "border-red-400 bg-red-50 text-red-950";
                    badgeClass = "border-red-600 bg-red-600 text-white";
                  } else {
                    optionClass = "border-slate-200 bg-slate-50/60 text-slate-500";
                  }
                } else if (isSelected) {
                  optionClass =
                    "border-blue-500 bg-blue-50 text-blue-950 ring-1 ring-blue-500/30";
                  badgeClass = "border-blue-600 bg-blue-600 text-white";
                }

                return (
                  <button
                    key={optKey}
                    type="button"
                    onClick={() => onSelectAnswer(question.id, optKey)}
                    disabled={revealAnswers}
                    className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all ${optionClass} ${
                      revealAnswers ? "cursor-default" : "cursor-pointer"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${badgeClass}`}
                    >
                      {optKey}
                    </span>
                    <span className="flex-1 pt-0.5 leading-relaxed">
                      {value}
                    </span>
                    {revealAnswers && isRightOption && (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    {revealAnswers && isSelected && !isRightOption && (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Check Explanation */}
            {revealAnswers && (
              <div
                className={`mt-4 rounded-xl border p-4 text-sm ${
                  isCorrect
                    ? "border-emerald-200 bg-emerald-50/70"
                    : "border-red-200 bg-red-50/60"
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      isCorrect ? "text-emerald-800" : "text-red-800"
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Chính xác! Đáp án: {expected}
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        {selected
                          ? `Bạn chọn ${selected} — Đáp án đúng: ${expected}`
                          : `Chưa trả lời — Đáp án đúng: ${expected}`}
                      </>
                    )}
                  </span>

                  {question.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {question.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200"
                        >
                          <Tag className="h-3 w-3 text-blue-500" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {question.explanation_vi && (
                  <p className="leading-relaxed text-slate-700">
                    <strong className="font-semibold text-slate-900">
                      Giải thích:{" "}
                    </strong>
                    {question.explanation_vi}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Check Group Button (Practice + Instant Check) */}
      {canCheckNow && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onCheckGroup}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-600 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-xs transition-colors hover:bg-blue-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>Kiểm tra đáp án nhóm này</span>
          </button>
        </div>
      )}

      {/* Collapsible Transcript & Translation after checking in Practice */}
      {revealAnswers && (group.transcript || group.translation_vi) && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap gap-2">
            {group.transcript && (
              <button
                type="button"
                onClick={() => setShowTranscript((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <BookOpenText className="h-3.5 w-3.5 text-blue-600" />
                <span>Transcript</span>
                {showTranscript ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            {group.translation_vi && (
              <button
                type="button"
                onClick={() => setShowTranslation((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Languages className="h-3.5 w-3.5 text-emerald-600" />
                <span>Bản dịch tiếng Việt</span>
                {showTranslation ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {showTranscript && group.transcript && (
            <div className="rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed whitespace-pre-line text-slate-800 border border-slate-200/70">
              {group.transcript}
            </div>
          )}

          {showTranslation && group.translation_vi && (
            <div className="rounded-xl bg-emerald-50/50 p-3.5 text-sm leading-relaxed whitespace-pre-line text-slate-800 border border-emerald-200/70">
              {group.translation_vi}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Pinned Audio Player for Part 1–4 */}
      {isListening && group.audio_url && (
        <div className="sticky top-[61px] z-10 bg-slate-50/95 pb-2 pt-1 backdrop-blur-xs">
          <AudioPlayer
            key={group.id}
            src={group.audio_url}
            locked={mode === "full_test"}
            autoPlayOnMount={mode === "full_test"}
            label={`${PART_LABELS[group.part_number] ?? `Part ${group.part_number}`}`}
          />
        </div>
      )}

      {/* Adaptive Layout */}
      {isPart5 ? (
        <div className="mx-auto w-full max-w-2xl">{questionsBlock}</div>
      ) : isReadingPassage ? (
        <div className="grid grid-cols-1 gap-4 lg:h-[calc(100vh-175px)] lg:grid-cols-2">
          <div className="overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:h-full">
            {hasImages && (
              <div className="mb-4 space-y-3">
                {group.image_urls.map((url, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${group.id}-img-${idx}`}
                    src={url}
                    alt={`Hình ảnh bài đọc ${idx + 1}`}
                    className="w-full rounded-xl border border-slate-200 object-contain"
                  />
                ))}
              </div>
            )}
            <HighlightablePassage
              key={group.id}
              html={passageHtml}
              onHtmlChange={onPassageHtmlChange}
            />
          </div>

          <div className="overflow-y-auto pr-1 lg:h-full">{questionsBlock}</div>
        </div>
      ) : hasImages ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-3 lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
              {group.image_urls.map((url, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${group.id}-img-${idx}`}
                  src={url}
                  alt={`Hình minh họa Part ${group.part_number} - ${idx + 1}`}
                  className="mx-auto max-h-[520px] w-full rounded-xl object-contain"
                />
              ))}
            </div>
          </div>

          <div>{questionsBlock}</div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-3xl">{questionsBlock}</div>
      )}
    </div>
  );
}

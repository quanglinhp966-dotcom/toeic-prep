"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { formatDuration } from "@/lib/ets-scoring";
import {
  WRITING_TASKS,
  type GeneratedSwPrompt,
  type WritingGradeResult,
  type WritingTaskType,
} from "@/types/sw";

export function WritingPracticeTab() {
  const [taskType, setTaskType] = useState<WritingTaskType>("w_email");
  const [generatedPrompt, setGeneratedPrompt] =
    useState<GeneratedSwPrompt | null>(null);
  const [customMode, setCustomMode] = useState(false);
  const [customPromptText, setCustomPromptText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [userResponse, setUserResponse] = useState("");
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [isGrading, setIsGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeResult, setGradeResult] = useState<WritingGradeResult | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const activeTask = useMemo(
    () => WRITING_TASKS.find((t) => t.id === taskType) ?? WRITING_TASKS[0],
    [taskType]
  );

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const wordCount = useMemo(() => {
    const trimmed = userResponse.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter(Boolean).length;
  }, [userResponse]);

  const effectivePromptText = customMode
    ? customPromptText.trim()
    : generatedPrompt
      ? [
          generatedPrompt.prompt_text,
          generatedPrompt.keywords?.length
            ? `Required keywords: ${generatedPrompt.keywords.join(", ")}`
            : "",
          generatedPrompt.requirements?.length
            ? `Requirements:\n- ${generatedPrompt.requirements.join("\n- ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n")
      : "";

  function handleSelectTask(nextTask: WritingTaskType) {
    setTaskType(nextTask);
    setGeneratedPrompt(null);
    setCustomMode(false);
    setGenError(null);
    setGradeError(null);
    setGradeResult(null);
    setTimerRunning(false);
    setElapsedSeconds(0);
  }

  async function handleGeneratePrompt() {
    setIsGenerating(true);
    setGenError(null);
    setGradeError(null);
    setGradeResult(null);
    setCustomMode(false);

    try {
      const response = await fetch("/api/ai/sw-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill: "writing", taskType }),
      });

      const payload = (await response.json().catch(() => null)) as {
        prompt?: GeneratedSwPrompt;
        error?: string;
      } | null;

      if (!response.ok || !payload?.prompt) {
        setGenError(payload?.error || "Không thể tạo đề mới lúc này.");
        return;
      }

      setGeneratedPrompt(payload.prompt);
      setUserResponse("");
      setElapsedSeconds(0);
      setTimerRunning(false);
    } catch {
      setGenError("Lỗi kết nối khi tạo đề bằng AI.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleGrade() {
    if (!effectivePromptText) {
      setGradeError(
        "Vui lòng bấm \"AI tạo đề mới\" hoặc tự nhập đề bài trước khi chấm điểm."
      );
      return;
    }
    if (!userResponse.trim()) {
      setGradeError("Vui lòng nhập bài viết của bạn trước khi chấm điểm.");
      return;
    }

    setTimerRunning(false);
    setIsGrading(true);
    setGradeError(null);
    setGradeResult(null);

    try {
      const response = await fetch("/api/ai/grade-writing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskType,
          prompt: effectivePromptText,
          userResponse: userResponse.trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        result?: WritingGradeResult;
        error?: string;
      } | null;

      if (!response.ok || !payload?.result) {
        setGradeError(payload?.error || "Không thể chấm điểm lúc này.");
        return;
      }

      setGradeResult(payload.result);
    } catch {
      setGradeError("Lỗi kết nối khi gửi bài chấm AI.");
    } finally {
      setIsGrading(false);
    }
  }

  async function handleCopySample(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  }

  const criteriaList = gradeResult
    ? [
        { key: "grammar", label: "Ngữ pháp (Grammar)", data: gradeResult.criteria.grammar },
        {
          key: "vocabulary",
          label: "Từ vựng (Vocabulary)",
          data: gradeResult.criteria.vocabulary,
        },
        {
          key: "coherence",
          label: "Mạch lạc (Coherence)",
          data: gradeResult.criteria.coherence,
        },
        {
          key: "task_completion",
          label: "Hoàn thành yêu cầu",
          data: gradeResult.criteria.task_completion,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Task Selector */}
      <div className="grid gap-3 sm:grid-cols-3">
        {WRITING_TASKS.map((task) => {
          const active = task.id === taskType;
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => handleSelectTask(task.id)}
              className={`rounded-2xl border-2 p-4 text-left transition-all ${
                active
                  ? "border-blue-600 bg-blue-50/60 shadow-xs"
                  : "border-slate-200 bg-white hover:border-blue-300"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="rounded-md bg-blue-100/80 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                  {task.code}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {task.timeHint}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">{task.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {task.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Prompt Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {customMode
                ? "Tự nhập đề bài riêng"
                : generatedPrompt?.title || `Đề luyện: ${activeTask.label}`}
            </h2>
            {!customMode && generatedPrompt?.instructions && (
              <p className="mt-0.5 text-xs text-slate-600">
                {generatedPrompt.instructions}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{customMode ? "Dùng đề AI" : "Tự nhập đề riêng"}</span>
            </button>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGeneratePrompt()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang tạo đề...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI tạo đề mới</span>
                </>
              )}
            </button>
          </div>
        </div>

        {genError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{genError}</span>
          </div>
        )}

        {customMode ? (
          <textarea
            value={customPromptText}
            onChange={(e) => setCustomPromptText(e.target.value)}
            rows={5}
            placeholder="Dán hoặc nhập đề bài TOEIC Writing của bạn vào đây (gồm email, yêu cầu hoặc 2 từ khóa)..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        ) : generatedPrompt ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed whitespace-pre-line text-slate-800">
              {generatedPrompt.prompt_text}
            </div>

            {generatedPrompt.keywords && generatedPrompt.keywords.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Từ khóa bắt buộc:
                </span>
                {generatedPrompt.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}

            {generatedPrompt.requirements &&
              generatedPrompt.requirements.length > 0 && (
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3.5">
                  <p className="mb-1.5 text-xs font-bold text-blue-900">
                    Yêu cầu cần đáp ứng:
                  </p>
                  <ul className="list-inside list-disc space-y-1 text-xs text-slate-800">
                    {generatedPrompt.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-500">
            Bấm <strong>&ldquo;AI tạo đề mới&rdquo;</strong> để sinh đề chuẩn ETS hoặc chọn{" "}
            <strong>&ldquo;Tự nhập đề riêng&rdquo;</strong>.
          </div>
        )}
      </section>

      {/* Writing Editor */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm font-bold text-slate-800">
              <Clock className="h-4 w-4 text-blue-600" />
              <span>{formatDuration(elapsedSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={() => setTimerRunning((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {timerRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Tạm dừng</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Bắt đầu đếm</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSeconds(0);
              }}
              aria-label="Đặt lại đồng hồ"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="text-xs font-semibold text-slate-600">
            Số từ:{" "}
            <span className="font-mono text-sm font-bold text-blue-700">
              {wordCount}
            </span>
            {activeTask.wordHint && (
              <span className="ml-1.5 text-slate-400">
                (Gợi ý: {activeTask.wordHint})
              </span>
            )}
          </div>
        </div>

        <textarea
          value={userResponse}
          onChange={(e) => {
            if (!timerRunning && userResponse.length === 0 && e.target.value.length > 0) {
              setTimerRunning(true);
            }
            setUserResponse(e.target.value);
          }}
          rows={taskType === "w_sentence" ? 3 : taskType === "w_email" ? 9 : 14}
          placeholder="Nhập bài viết tiếng Anh của bạn tại đây..."
          className="w-full rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
        />

        {gradeError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{gradeError}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={isGrading}
            onClick={() => void handleGrade()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {isGrading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>AI đang chấm bài...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Chấm điểm bằng AI</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Grading Result */}
      {gradeResult && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {/* Score Header */}
          <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-100">
                <Trophy className="h-4 w-4" />
                <span>Kết quả chấm TOEIC Writing</span>
              </div>
              <p className="text-lg font-bold">{gradeResult.band_label}</p>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-5xl font-extrabold">
                {gradeResult.estimated_score}
              </span>
              <span className="text-sm font-medium text-blue-100">/ 200</span>
            </div>
          </div>

          {/* 4 Criteria Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            {criteriaList.map(({ key, label, data }) => {
              const pct = Math.round((data.score / data.max_score) * 100);
              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {label}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-blue-700 ring-1 ring-blue-200">
                      {data.score}/{data.max_score}
                    </span>
                  </div>
                  <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 80
                          ? "bg-emerald-500"
                          : pct >= 55
                            ? "bg-blue-500"
                            : "bg-amber-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700">
                    {data.comment_vi}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Corrections Table */}
          <div>
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              Sửa lỗi chi tiết ({gradeResult.corrections.length})
            </h3>
            {gradeResult.corrections.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Bài viết rất tốt, không phát hiện lỗi đáng kể!</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {gradeResult.corrections.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-sm"
                  >
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-red-50 px-3 py-2 text-red-800">
                        <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-red-600">
                          Gốc (chưa chuẩn)
                        </span>
                        <span className="line-through">{c.original}</span>
                      </div>
                      <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
                        <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                          Sửa lại
                        </span>
                        <span className="font-semibold">{c.fixed}</span>
                      </div>
                    </div>
                    {c.reason_vi && (
                      <p className="mt-2 text-xs text-slate-600">
                        <strong className="text-slate-800">Lý do: </strong>
                        {c.reason_vi}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upgraded Sample */}
          {gradeResult.upgraded_sample && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-emerald-950">
                  Bài viết mẫu nâng cấp (mức 180–200 điểm)
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopySample(gradeResult.upgraded_sample)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">
                {gradeResult.upgraded_sample}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

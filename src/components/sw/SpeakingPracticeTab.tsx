"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Edit3,
  Lightbulb,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Trophy,
  Upload,
  Volume2,
} from "lucide-react";
import { formatDuration } from "@/lib/ets-scoring";
import {
  MAX_SPEAKING_AUDIO_BYTES,
  MAX_SPEAKING_RECORD_SECONDS,
  SPEAKING_TASKS,
  type GeneratedSwPrompt,
  type SpeakingGradeResult,
  type SpeakingTaskType,
} from "@/types/sw";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function speakEnglish(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore browser TTS failures
  }
}

export function SpeakingPracticeTab() {
  const [taskType, setTaskType] = useState<SpeakingTaskType>("s_read_aloud");
  const [generatedPrompt, setGeneratedPrompt] =
    useState<GeneratedSwPrompt | null>(null);
  const [customMode, setCustomMode] = useState(false);
  const [customPromptText, setCustomPromptText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Audio recording / upload state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Grading state
  const [isGrading, setIsGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeResult, setGradeResult] = useState<SpeakingGradeResult | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const activeTask = useMemo(
    () => SPEAKING_TASKS.find((t) => t.id === taskType) ?? SPEAKING_TASKS[0],
    [taskType]
  );

  // Cleanup preview URL and stream on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
  }, [audioPreviewUrl]);

  const effectivePromptText = customMode
    ? customPromptText.trim()
    : generatedPrompt?.prompt_text ?? "";

  function clearAudio() {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setAudioFile(null);
    setAudioPreviewUrl(null);
    setAudioError(null);
    setRecordSeconds(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function stopRecordingInternal() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    setIsRecording(false);
  }

  function handleSelectTask(nextTask: SpeakingTaskType) {
    if (isRecording) stopRecordingInternal();
    setTaskType(nextTask);
    setGeneratedPrompt(null);
    setCustomMode(false);
    setGenError(null);
    setGradeError(null);
    setGradeResult(null);
    clearAudio();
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
        body: JSON.stringify({ skill: "speaking", taskType }),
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
      clearAudio();
    } catch {
      setGenError("Lỗi kết nối khi tạo đề bằng AI.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleStartRecording() {
    setAudioError(null);
    setGradeError(null);
    clearAudio();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setAudioError(
        "Trình duyệt này không hỗ trợ ghi âm trực tiếp. Vui lòng dùng tính năng tải file audio từ máy (.mp3/.wav/.m4a)."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const supportedMime = preferredTypes.find((t) =>
        MediaRecorder.isTypeSupported(t)
      );

      const recorder = supportedMime
        ? new MediaRecorder(stream, {
            mimeType: supportedMime,
            audioBitsPerSecond: 64_000,
          })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const actualMime = (recorder.mimeType || "audio/webm").split(";")[0];
        const ext = actualMime.includes("mp4")
          ? "mp4"
          : actualMime.includes("ogg")
            ? "ogg"
            : "webm";

        const blob = new Blob(chunksRef.current, { type: actualMime });
        if (blob.size === 0) {
          setAudioError("Bản ghi rỗng. Vui lòng thử ghi âm lại.");
          return;
        }
        if (blob.size > MAX_SPEAKING_AUDIO_BYTES) {
          setAudioError(
            `Bản ghi nặng ${formatFileSize(blob.size)}, vượt giới hạn 4MB. Vui lòng thu ngắn hơn.`
          );
          return;
        }

        const recordedFile = new File([blob], `speaking-recording.${ext}`, {
          type: actualMime,
        });
        setAudioFile(recordedFile);
        setAudioPreviewUrl(URL.createObjectURL(blob));
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_SPEAKING_RECORD_SECONDS) {
            stopRecordingInternal();
            return MAX_SPEAKING_RECORD_SECONDS;
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setAudioError(
          "Trình duyệt đang chặn quyền truy cập micro. Hãy cấp quyền micro trên thanh địa chỉ hoặc tải file audio từ máy."
        );
      } else if (name === "NotFoundError") {
        setAudioError(
          "Không tìm thấy thiết bị micro. Bạn có thể tải file ghi âm (.mp3/.wav/.m4a) từ máy để chấm bài."
        );
      } else {
        setAudioError(
          "Không thể khởi động micro. Vui lòng thử lại hoặc tải file audio từ máy."
        );
      }
    }
  }

  function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    setAudioError(null);
    setGradeError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_SPEAKING_AUDIO_BYTES) {
      setAudioError(
        `File "${file.name}" nặng ${formatFileSize(
          file.size
        )}, vượt quá giới hạn tối đa 4MB. Vui lòng chọn file nhẹ hơn.`
      );
      event.target.value = "";
      return;
    }

    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setAudioFile(file);
    setAudioPreviewUrl(URL.createObjectURL(file));
  }

  async function handleGradeSpeaking() {
    if (!effectivePromptText) {
      setGradeError(
        "Vui lòng bấm \"AI tạo đề mới\" hoặc tự nhập đề bài trước khi chấm điểm."
      );
      return;
    }
    if (!audioFile) {
      setGradeError("Vui lòng ghi âm hoặc tải lên file audio trước khi gửi chấm.");
      return;
    }
    if (audioFile.size > MAX_SPEAKING_AUDIO_BYTES) {
      setGradeError("File audio vượt quá giới hạn tối đa 4MB.");
      return;
    }

    setIsGrading(true);
    setGradeError(null);
    setGradeResult(null);

    try {
      const formData = new FormData();
      formData.append("audio", audioFile);
      formData.append("taskType", taskType);
      formData.append("prompt", effectivePromptText);

      const response = await fetch("/api/ai/grade-speaking", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        result?: SpeakingGradeResult;
        error?: string;
      } | null;

      if (!response.ok || !payload?.result) {
        setGradeError(
          payload?.error || "Không thể nghe và chấm điểm lúc này. Vui lòng thử lại."
        );
        return;
      }

      setGradeResult(payload.result);
    } catch {
      setGradeError("Lỗi kết nối khi gửi bản ghi âm tới AI.");
    } finally {
      setIsGrading(false);
    }
  }

  async function handleCopyModel(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  }

  const recordPct = Math.min(
    100,
    (recordSeconds / MAX_SPEAKING_RECORD_SECONDS) * 100
  );

  const criteriaList = gradeResult
    ? [
        {
          key: "pronunciation",
          label: "Phát âm (Pronunciation)",
          data: gradeResult.criteria.pronunciation,
        },
        {
          key: "intonation_fluency",
          label: "Ngữ điệu & Trôi chảy",
          data: gradeResult.criteria.intonation_fluency,
        },
        {
          key: "grammar_vocab",
          label: "Ngữ pháp & Từ vựng",
          data: gradeResult.criteria.grammar_vocab,
        },
        {
          key: "relevance",
          label: "Bám sát đề bài",
          data: gradeResult.criteria.relevance,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Task Selector */}
      <div className="grid gap-3 sm:grid-cols-3">
        {SPEAKING_TASKS.map((task) => {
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
            rows={4}
            placeholder="Nhập đoạn văn cần đọc to hoặc câu hỏi Speaking của bạn..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        ) : generatedPrompt ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-[15px] leading-relaxed whitespace-pre-line text-slate-900">
            {generatedPrompt.prompt_text}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-500">
            Bấm <strong>&ldquo;AI tạo đề mới&rdquo;</strong> để sinh đề Speaking chuẩn ETS hoặc tự nhập đề riêng.
          </div>
        )}
      </section>

      {/* Audio Recorder & Upload Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRecording ? (
              <button
                type="button"
                onClick={() => void handleStartRecording()}
                disabled={isGrading}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-red-700 disabled:opacity-50"
              >
                <Mic className="h-4 w-4" />
                <span>
                  {audioFile ? "Ghi âm lại" : "Bắt đầu ghi âm"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecordingInternal}
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-slate-800"
              >
                <Square className="h-4 w-4 fill-red-500 text-red-500" />
                <span>Dừng ghi âm ({formatDuration(recordSeconds)})</span>
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
              <Upload className="h-4 w-4 text-blue-600" />
              <span>Tải file audio (.mp3/.wav/.m4a)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/m4a,audio/x-m4a,audio/webm,audio/ogg,.mp3,.wav,.m4a,.webm,.mp4"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <p className="text-xs text-slate-500">
            Tự động dừng ở <strong>{MAX_SPEAKING_RECORD_SECONDS} giây</strong> • Dung lượng tối đa{" "}
            <strong>4MB</strong> (gợi ý trả lời: {activeTask.timeHint}).
          </p>

          {/* Recording Progress Bar */}
          {isRecording && (
            <div className="w-full max-w-md space-y-1.5">
              <div className="flex items-center justify-between font-mono text-xs font-semibold text-red-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                  Đang thu âm...
                </span>
                <span>
                  {formatDuration(recordSeconds)} /{" "}
                  {formatDuration(MAX_SPEAKING_RECORD_SECONDS)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-red-100">
                <div
                  className="h-full rounded-full bg-red-600 transition-all duration-300"
                  style={{ width: `${recordPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {audioError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{audioError}</span>
          </div>
        )}

        {/* Preview Recorded / Uploaded Audio */}
        {audioFile && audioPreviewUrl && !isRecording && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-blue-950">
                Nghe lại bản ghi trước khi nộp: <code>{audioFile.name}</code> (
                {formatFileSize(audioFile.size)})
              </span>
              <button
                type="button"
                onClick={clearAudio}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-red-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Xóa bản ghi</span>
              </button>
            </div>
            <audio controls src={audioPreviewUrl} className="w-full" />
          </div>
        )}

        {gradeError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{gradeError}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={isGrading || isRecording || !audioFile}
            onClick={() => void handleGradeSpeaking()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGrading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>AI đang nghe &amp; chấm điểm...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Gửi AI nghe &amp; chấm điểm</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Speaking Result */}
      {gradeResult && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {/* Score Header */}
          <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-100">
                <Trophy className="h-4 w-4" />
                <span>Kết quả chấm TOEIC Speaking</span>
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

          {/* Transcript */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              Transcript (Những gì AI nghe được)
            </p>
            <p className="text-sm leading-relaxed text-slate-900">
              &ldquo;{gradeResult.transcript}&rdquo;
            </p>
          </div>

          {/* 4 Criteria */}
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

          {/* 3 Actionable Tips */}
          {gradeResult.tips_vi.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-900">
                <Lightbulb className="h-4 w-4 text-amber-600" />
                <span>3 điểm cần sửa ngay ở lần nói sau</span>
              </div>
              <ul className="list-inside list-disc space-y-1.5 text-sm text-slate-800">
                {gradeResult.tips_vi.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Model Answer */}
          {gradeResult.model_answer && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-emerald-950">
                  Câu trả lời mẫu tự nhiên
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakEnglish(gradeResult.model_answer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Nghe mẫu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyModel(gradeResult.model_answer)}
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
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">
                {gradeResult.model_answer}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

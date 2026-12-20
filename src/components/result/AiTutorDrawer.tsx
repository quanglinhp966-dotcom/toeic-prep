"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bot,
  Loader2,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import type { TutorChatMessage, TutorQuestionContext } from "@/types/vocab";

interface AiTutorDrawerProps {
  questionContext: TutorQuestionContext | null;
  messages: TutorChatMessage[];
  onMessagesChange: (questionId: string, nextMessages: TutorChatMessage[]) => void;
  onClose: () => void;
}

export function AiTutorDrawer({
  questionContext,
  messages,
  onMessagesChange,
  onClose,
}: AiTutorDrawerProps) {
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  if (!questionContext) return null;

  const isCorrect =
    questionContext.userAnswer &&
    questionContext.userAnswer.toUpperCase() ===
      questionContext.correctAnswer.toUpperCase();

  const quickPrompts = isCorrect
    ? [
        "Giải thích sâu hơn ngữ pháp câu này",
        "Dịch và phân tích cấu trúc câu này",
        "Cho 2 câu ví dụ tương tự",
      ]
    : [
        "Tại sao đáp án tôi chọn lại sai?",
        "Dịch và phân tích cấu trúc câu này",
        "Cho 2 câu ví dụ tương tự",
      ];

  async function sendMessage(text: string) {
    if (!questionContext || !text.trim() || isSending) return;
    setError(null);
    const trimmed = text.trim();
    const userMessage: TutorChatMessage = { role: "user", content: trimmed };
    const updatedMessages = [...messages, userMessage];

    onMessagesChange(questionContext.questionId, updatedMessages);
    setInput("");
    setIsSending(true);

    try {
      const response = await fetch("/api/ai/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionContext,
          messages: updatedMessages,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        reply?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.reply) {
        setError(payload?.error || "Gia sư AI chưa thể phản hồi lúc này.");
        return;
      }

      onMessagesChange(questionContext.questionId, [
        ...updatedMessages,
        { role: "assistant", content: payload.reply },
      ]);
    } catch {
      setError("Mất kết nối tới Gia sư AI. Vui lòng thử lại.");
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Gia sư AI TOEIC"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-blue-50/70 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gia sư AI TOEIC
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Câu <strong>{questionContext.questionNumber}</strong> • Part{" "}
                {questionContext.partNumber} • Bạn chọn:{" "}
                <strong
                  className={isCorrect ? "text-emerald-700" : "text-red-600"}
                >
                  {questionContext.userAnswer || "Bỏ qua"}
                </strong>{" "}
                / Đúng:{" "}
                <strong className="text-emerald-700">
                  {questionContext.correctAnswer}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo Gia sư AI"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Chat Transcript */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 text-sm text-slate-700">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-blue-900">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span>Chọn nhanh câu hỏi gợi ý:</span>
              </div>
              <div className="flex flex-col gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-left text-xs font-semibold text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={idx}
                className={`flex items-start gap-2.5 ${
                  isUser ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    isUser
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-blue-700"
                  }`}
                >
                  {isUser ? (
                    <User className="h-3.5 w-3.5" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" />
                  )}
                </div>

                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? "rounded-tr-sm bg-blue-600 text-white"
                      : "rounded-tl-sm border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-start gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-blue-700">
                <Bot className="h-3.5 w-3.5" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                <span>Gia sư đang suy nghĩ...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Quick Chips when chat already started */}
        {messages.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSending}
                onClick={() => void sendMessage(prompt)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nhập câu hỏi của bạn cho Gia sư AI..."
            disabled={isSending}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            aria-label="Gửi tin nhắn"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </aside>
    </div>
  );
}

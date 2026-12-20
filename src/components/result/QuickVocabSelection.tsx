"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";

interface QuickVocabSelectionProps {
  children: React.ReactNode;
}

interface SelectionPopup {
  word: string;
  contextSentence: string;
  top: number;
  left: number;
}

interface ToastState {
  type: "success" | "error";
  title: string;
  detail?: string;
}

function extractSurroundingSentence(text: string, needle: string): string {
  const cleanText = text.replace(/\s+/g, " ").trim();
  if (!cleanText) return "";
  const idx = cleanText.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return cleanText.slice(0, 220);

  let start = idx;
  while (start > 0 && !/[.!?]/.test(cleanText[start - 1])) {
    start--;
  }
  let end = idx + needle.length;
  while (end < cleanText.length && !/[.!?]/.test(cleanText[end])) {
    end++;
  }
  if (end < cleanText.length && /[.!?]/.test(cleanText[end])) {
    end++;
  }
  return cleanText.slice(start, end).trim().slice(0, 260);
}

export function QuickVocabSelection({ children }: QuickVocabSelectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [popup, setPopup] = useState<SelectionPopup | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const hidePopup = useCallback(() => {
    setPopup(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    function handleOutsideMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-vocab-trigger='true']")) return;
      hidePopup();
    }
    document.addEventListener("mousedown", handleOutsideMouseDown);
    return () =>
      document.removeEventListener("mousedown", handleOutsideMouseDown);
  }, [hidePopup]);

  function handleMouseUp() {
    const el = containerRef.current;
    if (!el || isSaving) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      hidePopup();
      return;
    }

    const rawText = selection.toString().replace(/\s+/g, " ").trim();
    if (!rawText || rawText.length > 60 || !/[A-Za-z]/.test(rawText)) {
      hidePopup();
      return;
    }

    const words = rawText.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 5) {
      hidePopup();
      return;
    }

    const range = selection.getRangeAt(0);
    if (
      !el.contains(range.startContainer) ||
      !el.contains(range.endContainer)
    ) {
      hidePopup();
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      hidePopup();
      return;
    }

    const blockEl =
      (range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement)
      )?.closest("p, div, li, td, h1, h2, h3, h4") ?? range.startContainer.parentElement;

    const contextText = blockEl?.textContent ?? rawText;
    const contextSentence = extractSurroundingSentence(contextText, rawText);

    setPopup({
      word: rawText,
      contextSentence,
      top: Math.max(10, rect.top - 46),
      left: Math.min(
        window.innerWidth - 180,
        Math.max(10, rect.left + rect.width / 2 - 80)
      ),
    });
  }

  async function handleSaveVocab() {
    if (!popup || isSaving) return;
    const targetWord = popup.word;
    const contextSentence = popup.contextSentence;

    setIsSaving(true);
    try {
      const lookupRes = await fetch("/api/vocab/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: targetWord, contextSentence }),
      });

      const lookupData = (await lookupRes.json().catch(() => null)) as {
        phonetic?: string;
        meaning_vi?: string;
        error?: string;
      } | null;

      if (!lookupRes.ok || !lookupData?.meaning_vi) {
        setToast({
          type: "error",
          title: `Không thể tra từ "${targetWord}"`,
          detail: lookupData?.error || "Vui lòng thử lại sau.",
        });
        return;
      }

      const saveRes = await fetch("/api/vocab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: targetWord,
          phonetic: lookupData.phonetic ?? "",
          meaning_vi: lookupData.meaning_vi,
          context_sentence: contextSentence,
        }),
      });

      const saveData = (await saveRes.json().catch(() => null)) as {
        updated?: boolean;
        error?: string;
      } | null;

      if (!saveRes.ok) {
        setToast({
          type: "error",
          title: `Không thể lưu từ "${targetWord}"`,
          detail: saveData?.error || "Vui lòng thử lại.",
        });
        return;
      }

      setToast({
        type: "success",
        title: saveData?.updated
          ? `Đã cập nhật "${targetWord}"`
          : `Đã lưu "${targetWord}" vào sổ SRS`,
        detail: `${lookupData.phonetic ? `${lookupData.phonetic} • ` : ""}${
          lookupData.meaning_vi
        }`,
      });
      window.getSelection()?.removeAllRanges();
      hidePopup();
    } catch {
      setToast({
        type: "error",
        title: "Lỗi kết nối khi lưu từ vựng",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div ref={containerRef} onMouseUp={handleMouseUp} className="relative">
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-200/70 bg-blue-50/50 px-3.5 py-2 text-xs text-blue-900">
        <BookMarked className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        <span>
          Mẹo học từ: Bôi đen 1–5 từ tiếng Anh bất kỳ trong đoạn văn, transcript hoặc câu hỏi để{" "}
          <strong>Lưu từ vựng (AI)</strong> vào sổ SRS.
        </span>
      </div>

      {children}

      {popup && (
        <button
          type="button"
          data-vocab-trigger="true"
          disabled={isSaving}
          onClick={() => void handleSaveVocab()}
          style={{
            position: "fixed",
            top: `${popup.top}px`,
            left: `${popup.left}px`,
            zIndex: 55,
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-blue-700 bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg transition-transform hover:scale-105 hover:bg-blue-700 disabled:opacity-75"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Đang tra &amp; lưu...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Lưu từ vựng (AI)</span>
            </>
          )}
        </button>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed right-5 bottom-5 z-60 flex max-w-sm items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-xl ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold">{toast.title}</p>
            {toast.detail && (
              <p className="mt-0.5 text-xs opacity-90">{toast.detail}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="rounded p-0.5 opacity-60 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

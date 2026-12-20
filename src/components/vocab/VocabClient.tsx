"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  Layers,
  List,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type { SavedVocabItem, SrsRating } from "@/types/vocab";

interface VocabClientProps {
  initialItems: SavedVocabItem[];
}

function speakEnglish(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser TTS errors
  }
}

function formatReviewDate(iso: string, nowTs: number | null): {
  label: string;
  isDue: boolean;
} {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return { label: iso, isDue: false };
  const isDue = nowTs !== null && ts <= nowTs;
  const dateStr = new Date(ts).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return { label: isDue ? `Đến hạn (${dateStr})` : dateStr, isDue };
}

export function VocabClient({ initialItems }: VocabClientProps) {
  const [items, setItems] = useState<SavedVocabItem[]>(initialItems);
  const [activeTab, setActiveTab] = useState<"review" | "list">("review");
  const [nowTs, setNowTs] = useState<number | null>(null);

  // Initialize current client timestamp safely after mount
  useEffect(() => {
    const t = window.setTimeout(() => setNowTs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  // Review state
  const [reviewAllMode, setReviewAllMode] = useState(false);
  const [reviewedIdsInSession, setReviewedIdsInSession] = useState<Set<string>>(
    () => new Set()
  );
  const [isFlipped, setIsFlipped] = useState(false);
  const [isRating, setIsRating] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // List & Add form state
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newPhonetic, setNewPhonetic] = useState("");
  const [newMeaning, setNewMeaning] = useState("");
  const [newContext, setNewContext] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const dueItems = useMemo(() => {
    if (nowTs === null) return [];
    return items.filter((item) => Date.parse(item.next_review_at) <= nowTs);
  }, [items, nowTs]);

  const reviewQueue = useMemo(() => {
    const source = reviewAllMode ? items : dueItems;
    return source.filter((item) => !reviewedIdsInSession.has(item.id));
  }, [reviewAllMode, items, dueItems, reviewedIdsInSession]);

  const currentCard = reviewQueue[0] ?? null;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.word.toLowerCase().includes(q) ||
        item.meaning_vi.toLowerCase().includes(q) ||
        (item.context_sentence ?? "").toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  async function handleRate(rating: SrsRating) {
    if (!currentCard || isRating) return;
    setIsRating(true);
    setReviewError(null);

    try {
      const response = await fetch(`/api/vocab/${currentCard.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });

      const payload = (await response.json().catch(() => null)) as {
        item?: SavedVocabItem;
        error?: string;
      } | null;

      if (!response.ok || !payload?.item) {
        setReviewError(payload?.error || "Không thể cập nhật tiến độ ôn tập.");
        return;
      }

      const updatedItem = payload.item;
      setItems((prev) =>
        prev.map((it) => (it.id === updatedItem.id ? updatedItem : it))
      );
      setReviewedIdsInSession((prev) => {
        const next = new Set(prev);
        next.add(updatedItem.id);
        return next;
      });
      setIsFlipped(false);
    } catch {
      setReviewError("Lỗi kết nối khi cập nhật thẻ từ vựng.");
    } finally {
      setIsRating(false);
    }
  }

  function handleStartReviewAll() {
    setReviewAllMode(true);
    setReviewedIdsInSession(new Set());
    setIsFlipped(false);
    setReviewError(null);
  }

  async function handleAiLookup() {
    const word = newWord.trim();
    if (!word) {
      setFormError("Vui lòng nhập từ tiếng Anh trước khi tra AI.");
      return;
    }
    setFormError(null);
    setFormSuccess(null);
    setIsLookingUp(true);
    try {
      const response = await fetch("/api/vocab/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word,
          contextSentence: newContext.trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        phonetic?: string;
        meaning_vi?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.meaning_vi) {
        setFormError(payload?.error || "Không thể tra từ bằng AI.");
        return;
      }

      setNewPhonetic(payload.phonetic ?? "");
      setNewMeaning(payload.meaning_vi);
    } catch {
      setFormError("Lỗi kết nối tới dịch vụ tra từ AI.");
    } finally {
      setIsLookingUp(false);
    }
  }

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!newWord.trim() || !newMeaning.trim()) {
      setFormError("Vui lòng nhập đầy đủ từ tiếng Anh và nghĩa tiếng Việt.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/vocab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: newWord.trim(),
          phonetic: newPhonetic.trim(),
          meaning_vi: newMeaning.trim(),
          context_sentence: newContext.trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        item?: SavedVocabItem;
        updated?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.item) {
        setFormError(payload?.error || "Không thể lưu từ vựng.");
        return;
      }

      const saved = payload.item;
      setItems((prev) => {
        const exists = prev.some((it) => it.id === saved.id);
        if (exists) {
          return prev.map((it) => (it.id === saved.id ? saved : it));
        }
        return [saved, ...prev];
      });

      setFormSuccess(
        payload.updated
          ? `Đã cập nhật lại từ "${saved.word}".`
          : `Đã thêm từ "${saved.word}" vào sổ từ vựng.`
      );
      setNewWord("");
      setNewPhonetic("");
      setNewMeaning("");
      setNewContext("");
    } catch {
      setFormError("Lỗi kết nối khi lưu từ vựng.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      const response = await fetch(`/api/vocab/${id}`, { method: "DELETE" });
      if (!response.ok) return;
      setItems((prev) => prev.filter((it) => it.id !== id));
    } finally {
      setDeletingId(null);
    }
  }

  const nextGoodDays = currentCard
    ? Math.max(2, (currentCard.interval_days || 1) * 2)
    : 2;
  const nextEasyDays = currentCard
    ? Math.max(4, (currentCard.interval_days || 1) * 3)
    : 4;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sổ từ vựng SRS
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ôn tập lặp lại ngắt quãng để ghi nhớ từ vựng TOEIC lâu dài.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800 ring-1 ring-amber-200">
            Đến hạn: {nowTs === null ? "—" : dueItems.length}
          </span>
          <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-blue-800 ring-1 ring-blue-200">
            Tổng: {items.length} từ
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("review")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "review"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Ôn tập Flashcard (SRS)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("list")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "list"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <List className="h-4 w-4" />
          <span>Danh sách từ đã lưu ({items.length})</span>
        </button>
      </div>

      {/* Tab 1: SRS Flashcard Review */}
      {activeTab === "review" && (
        <div className="mx-auto max-w-xl">
          {reviewError && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{reviewError}</span>
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <BookMarked className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              <p className="text-base font-semibold text-slate-800">
                Sổ từ vựng của bạn đang trống
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Bôi đen từ tiếng Anh ở trang Kết quả để lưu nhanh bằng AI, hoặc thêm thủ công ở tab Danh sách.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("list");
                  setShowAddForm(true);
                }}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm từ đầu tiên</span>
              </button>
            </div>
          ) : !currentCard ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 px-6 py-14 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
              <p className="text-lg font-bold text-emerald-950">
                {reviewAllMode
                  ? "Bạn đã ôn xong toàn bộ từ vựng!"
                  : "Tuyệt vời! Bạn đã ôn hết từ đến hạn hôm nay."}
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                Hiện có <strong>{items.length}</strong> từ đã lưu trong sổ từ vựng của bạn.
              </p>
              <button
                type="button"
                onClick={handleStartReviewAll}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Ôn lại toàn bộ từ đã lưu</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>
                  {reviewAllMode ? "Chế độ: Ôn toàn bộ" : "Chế độ: Từ đến hạn"}
                </span>
                <span>Còn lại {reviewQueue.length} thẻ</span>
              </div>

              {/* Flashcard */}
              <div
                onClick={() => setIsFlipped((prev) => !prev)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    setIsFlipped((prev) => !prev);
                  }
                }}
                className="flex min-h-[290px] cursor-pointer flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                    {currentCard.word}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(currentCard.word);
                    }}
                    title="Nghe phát âm (en-US)"
                    aria-label="Nghe phát âm"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>

                {!isFlipped ? (
                  <p className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Bấm vào thẻ để xem phiên âm &amp; nghĩa tiếng Việt</span>
                  </p>
                ) : (
                  <div className="mt-5 w-full space-y-3 border-t border-slate-100 pt-5">
                    {currentCard.phonetic && (
                      <p className="font-mono text-sm font-medium text-blue-700">
                        {currentCard.phonetic}
                      </p>
                    )}
                    <p className="text-xl font-bold text-slate-900">
                      {currentCard.meaning_vi}
                    </p>
                    {currentCard.context_sentence && (
                      <div className="rounded-xl bg-slate-50 px-4 py-3 text-left text-sm leading-relaxed text-slate-700">
                        <div className="flex items-start justify-between gap-2">
                          <span className="italic">
                            &ldquo;{currentCard.context_sentence}&rdquo;
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(currentCard.context_sentence ?? "");
                            }}
                            aria-label="Nghe câu ví dụ"
                            className="shrink-0 rounded-md p-1 text-blue-600 hover:bg-blue-100"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Chu kỳ hiện tại: {currentCard.interval_days} ngày
                    </p>
                  </div>
                )}
              </div>

              {/* Rating Buttons */}
              {isFlipped && (
                <div className="grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    disabled={isRating}
                    onClick={() => void handleRate("again")}
                    className="rounded-2xl border border-red-200 bg-red-50 px-3 py-3 text-center transition-colors hover:bg-red-100 disabled:opacity-60"
                  >
                    <span className="block text-sm font-bold text-red-700">
                      Quên
                    </span>
                    <span className="mt-0.5 block text-[11px] text-red-600">
                      Ôn lại sau 1 ngày
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isRating}
                    onClick={() => void handleRate("good")}
                    className="rounded-2xl border border-blue-200 bg-blue-50 px-3 py-3 text-center transition-colors hover:bg-blue-100 disabled:opacity-60"
                  >
                    <span className="block text-sm font-bold text-blue-700">
                      Tạm nhớ
                    </span>
                    <span className="mt-0.5 block text-[11px] text-blue-600">
                      +{nextGoodDays} ngày
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isRating}
                    onClick={() => void handleRate("easy")}
                    className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-center transition-colors hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <span className="block text-sm font-bold text-emerald-700">
                      Nhớ chắc
                    </span>
                    <span className="mt-0.5 block text-[11px] text-emerald-600">
                      +{nextEasyDays} ngày
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Saved Vocabulary List */}
      {activeTab === "list" && (
        <div className="space-y-5">
          {/* Search & Add Button */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm từ tiếng Anh, nghĩa tiếng Việt hoặc câu ngữ cảnh..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa tìm kiếm"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFormError(null);
                setFormSuccess(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm từ thủ công</span>
            </button>
          </div>

          {/* Manual Add Form */}
          {showAddForm && (
            <form
              onSubmit={handleAddSubmit}
              className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Thêm từ vựng mới
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label="Đóng form"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              {formSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {formSuccess}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Từ / cụm từ tiếng Anh *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={newWord}
                      onChange={(e) => setNewWord(e.target.value)}
                      placeholder="VD: reimburse"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isLookingUp}
                      onClick={() => void handleAiLookup()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                    >
                      {isLookingUp ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>AI điền nghĩa</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phiên âm IPA
                  </label>
                  <input
                    type="text"
                    value={newPhonetic}
                    onChange={(e) => setNewPhonetic(e.target.value)}
                    placeholder="VD: /ˌriː.ɪmˈbɜːrs/"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nghĩa tiếng Việt *
                </label>
                <input
                  type="text"
                  required
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                  placeholder="VD: hoàn trả chi phí"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Câu ngữ cảnh (tùy chọn)
                </label>
                <input
                  type="text"
                  value={newContext}
                  onChange={(e) => setNewContext(e.target.value)}
                  placeholder="VD: The company will reimburse employees for travel expenses."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Lưu từ vựng</span>
                </button>
              </div>
            </form>
          )}

          {/* Vocab Table */}
          {filteredList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
              {items.length === 0
                ? "Chưa có từ vựng nào được lưu."
                : "Không tìm thấy từ nào khớp với từ khóa."}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Từ vựng</th>
                      <th className="px-4 py-3">Nghĩa &amp; Ngữ cảnh</th>
                      <th className="px-4 py-3">Ôn kế tiếp</th>
                      <th className="px-4 py-3 text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredList.map((item) => {
                      const reviewInfo = formatReviewDate(
                        item.next_review_at,
                        nowTs
                      );
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 align-top">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                {item.word}
                              </span>
                              <button
                                type="button"
                                onClick={() => speakEnglish(item.word)}
                                aria-label={`Phát âm ${item.word}`}
                                className="rounded-md p-1 text-blue-600 hover:bg-blue-50"
                              >
                                <Volume2 className="h-4 w-4" />
                              </button>
                            </div>
                            {item.phonetic && (
                              <p className="mt-0.5 font-mono text-xs text-slate-500">
                                {item.phonetic}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-medium text-slate-900">
                              {item.meaning_vi}
                            </p>
                            {item.context_sentence && (
                              <p className="mt-1 text-xs italic text-slate-500">
                                &ldquo;{item.context_sentence}&rdquo;
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                reviewInfo.isDue
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {reviewInfo.label}
                            </span>
                            <p className="mt-1 text-[11px] text-slate-400">
                              Chu kỳ: {item.interval_days} ngày
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right align-top">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              aria-label={`Xóa ${item.word}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

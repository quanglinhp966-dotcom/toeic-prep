"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Clock,
  FileText,
  History,
  Layers,
  Search,
  Trophy,
  X,
} from "lucide-react";
import { formatDuration, formatTestTypeLabel } from "@/lib/ets-scoring";
import type { RecentAttemptItem, TestLibraryItem } from "@/types/toeic";

interface TestLibraryClientProps {
  tests: TestLibraryItem[];
  attempts: RecentAttemptItem[];
  attemptsError: string | null;
}

function formatPartsSummary(parts: number[]): string {
  if (parts.length === 0) return "Chưa có câu hỏi";
  const sorted = [...parts].sort((a, b) => a - b);
  if (sorted.length === 7) return "Part 1–7";
  const isContiguous =
    sorted.length > 2 &&
    sorted[sorted.length - 1] - sorted[0] === sorted.length - 1;
  if (isContiguous) {
    return `Part ${sorted[0]}–${sorted[sorted.length - 1]}`;
  }
  return `Part ${sorted.join(", ")}`;
}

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

export function TestLibraryClient({
  tests,
  attempts,
  attemptsError,
}: TestLibraryClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>("all");

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>();
    for (const t of tests) {
      if (typeof t.year === "number") yearSet.add(t.year);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [tests]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tests.filter((test) => {
      const matchesTitle = !q || test.title.toLowerCase().includes(q);
      const matchesYear =
        selectedYear === "all" || String(test.year ?? "") === selectedYear;
      return matchesTitle && matchesYear;
    });
  }, [tests, searchQuery, selectedYear]);

  const hasFilters = searchQuery.trim() !== "" || selectedYear !== "all";

  return (
    <div className="space-y-10">
      {/* Test Library Section */}
      <section aria-labelledby="library-heading">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1
              id="library-heading"
              className="text-2xl font-bold tracking-tight text-slate-900"
            >
              Kho đề luyện thi TOEIC
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Chọn bộ đề để vào phòng thi ảo hoặc luyện tập từng Part theo mục tiêu.
            </p>
          </div>
          <div className="text-sm font-medium text-slate-500">
            Hiển thị{" "}
            <span className="font-semibold text-slate-900">
              {filteredTests.length}
            </span>{" "}
            / {tests.length} bộ đề
          </div>
        </div>

        {/* Search & Year Filter Bar */}
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm theo tên bộ đề (VD: ETS 2024, Mini-Test...)"
              aria-label="Tìm kiếm theo tên bộ đề"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label="Lọc theo năm"
                className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-9 text-sm font-medium text-slate-700 transition-colors focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:outline-none sm:w-44"
              >
                <option value="all">Tất cả các năm</option>
                {availableYears.map((year) => (
                  <option key={year} value={String(year)}>
                    Năm {year}
                  </option>
                ))}
              </select>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedYear("all");
                }}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Đặt lại
              </button>
            )}
          </div>
        </div>

        {/* Test Cards Grid */}
        {tests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="text-base font-semibold text-slate-800">
              Chưa có bộ đề nào trong kho đề
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Hãy chạy bot nạp đề để thêm đề thi mới vào hệ thống.
            </p>
          </div>
        ) : filteredTests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <Search className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-800">
              Không tìm thấy bộ đề phù hợp
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Thử đổi từ khóa tìm kiếm hoặc chọn năm khác.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTests.map((test) => (
              <article
                key={test.id}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md"
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200/70 ring-inset">
                      {formatTestTypeLabel(test.test_type)}
                    </span>
                    {test.year && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {test.year}
                      </span>
                    )}
                  </div>

                  <h2 className="text-base font-bold leading-snug text-slate-900 group-hover:text-blue-700 transition-colors">
                    {test.title}
                  </h2>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-blue-500" />
                      <strong className="font-semibold text-slate-900">
                        {test.question_count}
                      </strong>{" "}
                      câu hỏi
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-slate-400" />
                      {formatPartsSummary(test.parts)}
                    </span>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <Link
                    href={`/test/${test.id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus:ring-2 focus:ring-blue-500/40 focus:outline-none"
                  >
                    <span>Vào làm bài</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Recent Attempts History Section */}
      <section aria-labelledby="history-heading">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h2
              id="history-heading"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Lịch sử làm bài gần đây
            </h2>
          </div>
        </div>

        {attemptsError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Không thể tải lịch sử làm bài: {attemptsError}
          </div>
        ) : attempts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
            <Trophy className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              Bạn chưa hoàn thành bài thi nào.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Sau khi nộp bài, điểm số và lịch sử xem lại sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Bộ đề</th>
                    <th className="px-4 py-3">Chế độ</th>
                    <th className="px-4 py-3 text-center">Điểm tổng</th>
                    <th className="px-4 py-3 text-center">L / R</th>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3">Hoàn thành</th>
                    <th className="px-4 py-3 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.map((attempt) => {
                    const isFull = attempt.mode === "full_test";
                    return (
                      <tr
                        key={attempt.id}
                        className="group transition-colors hover:bg-blue-50/40"
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            href={`/result/${attempt.id}`}
                            className="font-semibold text-slate-900 group-hover:text-blue-700"
                          >
                            {attempt.test_title}
                          </Link>
                          {attempt.selected_parts.length > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatPartsSummary(attempt.selected_parts)}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              isFull
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isFull ? "Thi thật" : "Luyện tập"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-bold text-blue-700">
                            {attempt.total_score}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center text-xs font-medium text-slate-600">
                          {attempt.listening_score} / {attempt.reading_score}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatDuration(attempt.duration_seconds)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatDateVi(attempt.completed_at)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            href={`/result/${attempt.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                          >
                            Xem lại
                            <ChevronRight className="h-4 w-4" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

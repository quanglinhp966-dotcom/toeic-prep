"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getTagLabelVi } from "@/lib/tag-labels";

export interface AnalyticsSummary {
  totalAttempts: number;
  highestScore: number;
  recentAverageScore: number;
  totalQuestionsSolved: number;
}

export interface ScoreHistoryPoint {
  id: string;
  label: string;
  testTitle: string;
  dateLabel: string;
  total: number;
  listening: number;
  reading: number;
}

export interface PartAccuracyPoint {
  partNumber: number;
  partLabel: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface TagErrorStat {
  tag: string;
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
  wrongRate: number;
}

interface AnalyticsClientProps {
  summary: AnalyticsSummary;
  scoreHistory: ScoreHistoryPoint[];
  partAccuracy: PartAccuracyPoint[];
  tagStats: TagErrorStat[];
}

export function AnalyticsClient({
  summary,
  scoreHistory,
  partAccuracy,
  tagStats,
}: AnalyticsClientProps) {
  if (summary.totalAttempts === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Phân tích điểm yếu
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Theo dõi tiến bộ điểm số, độ chính xác theo từng Part và các dạng bài hay sai nhất.
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <BarChart3 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-base font-semibold text-slate-800">
            Chưa có dữ liệu làm bài để phân tích
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Hãy hoàn thành ít nhất 1 đề thi để hệ thống vẽ biểu đồ tiến bộ và thống kê dạng bài yếu.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <span>Vào Kho đề ngay</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Phân tích điểm yếu &amp; tiến bộ
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tổng hợp tự động từ {summary.totalAttempts} lượt làm bài của bạn.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Target className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tổng số lần làm bài
          </p>
          <p className="mt-1 text-3xl font-extrabold text-slate-900">
            {summary.totalAttempts}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Award className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Điểm cao nhất
          </p>
          <p className="mt-1 text-3xl font-extrabold text-blue-700">
            {summary.highestScore}
            <span className="ml-1 text-sm font-medium text-slate-400">/990</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <TrendingUp className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Trung bình gần đây
          </p>
          <p className="mt-1 text-3xl font-extrabold text-emerald-700">
            {summary.recentAverageScore}
            <span className="ml-1 text-sm font-medium text-slate-400">/990</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tổng số câu đã giải
          </p>
          <p className="mt-1 text-3xl font-extrabold text-slate-900">
            {summary.totalQuestionsSolved}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Score Progress Line Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Biểu đồ tiến bộ điểm số
            </h2>
            <p className="text-xs text-slate-500">
              Điểm Tổng, Listening và Reading qua từng lần nộp bài.
            </p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={scoreHistory}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  domain={[0, 990]}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as ScoreHistoryPoint | undefined;
                    if (!row) return "";
                    return `${row.testTitle} (${row.dateLabel})`;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="total"
                  name="Tổng điểm"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#2563eb" }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="listening"
                  name="Listening"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#0ea5e9" }}
                />
                <Line
                  type="monotone"
                  dataKey="reading"
                  name="Reading"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#10b981" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Part Accuracy Bar Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Độ chính xác theo từng Part (Part 1–7)
            </h2>
            <p className="text-xs text-slate-500">
              Tỷ lệ trả lời đúng (%) cộng dồn từ tất cả các bài đã làm.
            </p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={partAccuracy}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="partLabel"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                  formatter={(value, _name, item) => {
                    const row = item?.payload as PartAccuracyPoint | undefined;
                    if (!row || row.total === 0) return ["Chưa làm", "Độ chính xác"];
                    return [
                      `${value}% (${row.correct}/${row.total} câu đúng)`,
                      "Độ chính xác",
                    ];
                  }}
                />
                <Bar dataKey="accuracy" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {partAccuracy.map((entry) => {
                    const fill =
                      entry.total === 0
                        ? "#e2e8f0"
                        : entry.accuracy >= 80
                          ? "#10b981"
                          : entry.accuracy >= 50
                            ? "#2563eb"
                            : "#f59e0b";
                    return <Cell key={`cell-${entry.partNumber}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Top Wrong Tags Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Top dạng bài hay sai nhất
            </h2>
            <p className="text-xs text-slate-500">
              Xếp theo tỷ lệ sai giảm dần dựa trên nhãn phân loại AI (`tags`).
            </p>
          </div>
        </div>

        {tagStats.length === 0 ? (
          <p className="rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-500">
            Chưa có đủ dữ liệu tag cho các câu đã làm.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Dạng bài</th>
                  <th className="px-3 py-3 text-center">Đúng</th>
                  <th className="px-3 py-3 text-center">Sai / Bỏ qua</th>
                  <th className="px-3 py-3 text-center">Tổng</th>
                  <th className="px-4 py-3">Tỷ lệ sai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tagStats.map((item) => {
                  const barColor =
                    item.wrongRate >= 50
                      ? "bg-red-500"
                      : item.wrongRate >= 25
                        ? "bg-amber-500"
                        : "bg-emerald-500";
                  const badgeColor =
                    item.wrongRate >= 50
                      ? "text-red-700 bg-red-50"
                      : item.wrongRate >= 25
                        ? "text-amber-800 bg-amber-50"
                        : "text-emerald-700 bg-emerald-50";

                  return (
                    <tr key={item.tag} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {getTagLabelVi(item.tag)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {item.tag}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-center font-semibold text-emerald-700">
                        {item.correct}
                      </td>
                      <td className="px-3 py-3 text-center font-semibold text-red-600">
                        {item.wrong + item.unanswered}
                      </td>
                      <td className="px-3 py-3 text-center text-slate-600">
                        {item.total}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2.5 w-32 overflow-hidden rounded-full bg-slate-100 sm:w-44">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${item.wrongRate}%` }}
                            />
                          </div>
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-bold ${badgeColor}`}
                          >
                            {item.wrongRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

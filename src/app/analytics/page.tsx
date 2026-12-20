import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Navbar } from "@/components/Navbar";
import {
  AnalyticsClient,
  type AnalyticsSummary,
  type PartAccuracyPoint,
  type ScoreHistoryPoint,
  type TagErrorStat,
} from "@/components/analytics/AnalyticsClient";
import { getUserAnswer } from "@/types/toeic";

interface AttemptRow {
  id: string;
  test_id: string;
  selected_parts: number[] | null;
  user_answers: Record<string, string> | null;
  listening_score: number;
  reading_score: number;
  total_score: number;
  completed_at: string;
  tests: { title: string } | Array<{ title: string }> | null;
}

interface GroupRow {
  id: string;
  test_id: string;
  part_number: number;
  questions: Array<{
    id: string;
    question_number: number;
    correct_answer: string;
    tags: string[] | null;
  }> | null;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1
  ).padStart(2, "0")}`;
}

async function AnalyticsContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: attempts, error: attemptsError } = await supabase
    .from("user_attempts")
    .select(
      `
      id,
      test_id,
      selected_parts,
      user_answers,
      listening_score,
      reading_score,
      total_score,
      completed_at,
      tests ( title )
    `
    )
    .eq("user_id", user.id)
    .order("completed_at", { ascending: true })
    .returns<AttemptRow[]>();

  if (attemptsError) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar userEmail={user.email ?? ""} />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <p>Không thể tải dữ liệu phân tích: {attemptsError.message}</p>
          </div>
        </main>
      </div>
    );
  }

  const safeAttempts = attempts ?? [];
  const testIds = Array.from(new Set(safeAttempts.map((a) => a.test_id)));

  const groupsByTest = new Map<string, GroupRow[]>();
  if (testIds.length > 0) {
    const { data: groups } = await supabase
      .from("question_groups")
      .select(
        `
        id,
        test_id,
        part_number,
        questions (
          id,
          question_number,
          correct_answer,
          tags
        )
      `
      )
      .in("test_id", testIds)
      .returns<GroupRow[]>();

    for (const g of groups ?? []) {
      const list = groupsByTest.get(g.test_id) ?? [];
      list.push(g);
      groupsByTest.set(g.test_id, list);
    }
  }

  const partTotals = new Map<number, { correct: number; total: number }>();
  for (let p = 1; p <= 7; p++) {
    partTotals.set(p, { correct: 0, total: 0 });
  }

  const tagTotals = new Map<
    string,
    { correct: number; wrong: number; unanswered: number; total: number }
  >();

  let totalQuestionsSolved = 0;

  for (const attempt of safeAttempts) {
    const testGroups = groupsByTest.get(attempt.test_id) ?? [];
    const selectedSet =
      Array.isArray(attempt.selected_parts) && attempt.selected_parts.length > 0
        ? new Set(attempt.selected_parts)
        : null;
    const answers =
      attempt.user_answers && typeof attempt.user_answers === "object"
        ? attempt.user_answers
        : {};

    for (const group of testGroups) {
      if (selectedSet && !selectedSet.has(group.part_number)) continue;

      const partEntry = partTotals.get(group.part_number) ?? {
        correct: 0,
        total: 0,
      };

      for (const q of group.questions ?? []) {
        const selected = getUserAnswer(answers, q);
        const expected = (q.correct_answer || "").trim().toUpperCase();
        const isCorrect = Boolean(selected && selected === expected);
        const isUnanswered = !selected;

        totalQuestionsSolved += 1;
        partEntry.total += 1;
        if (isCorrect) partEntry.correct += 1;

        for (const rawTag of q.tags ?? []) {
          const tag = rawTag.trim();
          if (!tag) continue;
          const entry = tagTotals.get(tag) ?? {
            correct: 0,
            wrong: 0,
            unanswered: 0,
            total: 0,
          };
          entry.total += 1;
          if (isCorrect) entry.correct += 1;
          else if (isUnanswered) entry.unanswered += 1;
          else entry.wrong += 1;
          tagTotals.set(tag, entry);
        }
      }

      partTotals.set(group.part_number, partEntry);
    }
  }

  const highestScore = safeAttempts.reduce(
    (max, a) => Math.max(max, a.total_score ?? 0),
    0
  );
  const recentFive = safeAttempts.slice(-5);
  const recentAverageScore =
    recentFive.length > 0
      ? Math.round(
          recentFive.reduce((sum, a) => sum + (a.total_score ?? 0), 0) /
            recentFive.length
        )
      : 0;

  const summary: AnalyticsSummary = {
    totalAttempts: safeAttempts.length,
    highestScore,
    recentAverageScore,
    totalQuestionsSolved,
  };

  const scoreHistory: ScoreHistoryPoint[] = safeAttempts.map((a, idx) => {
    const testObj = Array.isArray(a.tests) ? a.tests[0] : a.tests;
    const dateLabel = formatShortDate(a.completed_at);
    return {
      id: a.id,
      label: `#${idx + 1} (${dateLabel})`,
      testTitle: testObj?.title ?? "Đề TOEIC",
      dateLabel,
      total: a.total_score ?? 0,
      listening: a.listening_score ?? 0,
      reading: a.reading_score ?? 0,
    };
  });

  const partAccuracy: PartAccuracyPoint[] = Array.from(partTotals.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([partNumber, stat]) => ({
      partNumber,
      partLabel: `Part ${partNumber}`,
      correct: stat.correct,
      total: stat.total,
      accuracy:
        stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
    }));

  const tagStats: TagErrorStat[] = Array.from(tagTotals.entries())
    .map(([tag, stat]) => ({
      tag,
      correct: stat.correct,
      wrong: stat.wrong,
      unanswered: stat.unanswered,
      total: stat.total,
      wrongRate:
        stat.total > 0
          ? Math.round(((stat.wrong + stat.unanswered) / stat.total) * 100)
          : 0,
    }))
    .sort((a, b) =>
      b.wrongRate !== a.wrongRate
        ? b.wrongRate - a.wrongRate
        : b.wrong + b.unanswered - (a.wrong + a.unanswered)
    );

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar userEmail={user.email ?? ""} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <AnalyticsClient
          summary={summary}
          scoreHistory={scoreHistory}
          partAccuracy={partAccuracy}
          tagStats={tagStats}
        />
      </main>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải dữ liệu phân tích...</span>
          </div>
        </div>
      }
    >
      <AnalyticsContent />
    </Suspense>
  );
}

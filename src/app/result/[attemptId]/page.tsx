import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { calculateToeicScore } from "@/lib/ets-scoring";
import { Navbar } from "@/components/Navbar";
import { ResultReviewClient } from "@/components/result/ResultReviewClient";
import type {
  ToeicQuestion,
  ToeicQuestionGroup,
  ToeicTestDetail,
  UserAttemptDetail,
} from "@/types/toeic";

interface RawGroupRow {
  id: string;
  test_id: string;
  part_number: number;
  order_index: number;
  audio_url: string | null;
  image_urls: string[] | null;
  passage_html: string | null;
  transcript: string | null;
  translation_vi: string | null;
  questions: Array<{
    id: string;
    group_id: string;
    question_number: number;
    content: string | null;
    options: Record<string, string> | null;
    correct_answer: string;
    explanation_vi: string | null;
    tags: string[] | null;
  }> | null;
}

async function ResultLoader({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: attemptRow, error: attemptError } = await supabase
    .from("user_attempts")
    .select(
      "id, user_id, test_id, mode, selected_parts, user_answers, listening_score, reading_score, total_score, duration_seconds, completed_at"
    )
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .single<UserAttemptDetail>();

  if (attemptError || !attemptRow) {
    notFound();
  }

  const selectedParts = Array.isArray(attemptRow.selected_parts)
    ? attemptRow.selected_parts
    : [];

  let groupsQuery = supabase
    .from("question_groups")
    .select(
      `
      id,
      test_id,
      part_number,
      order_index,
      audio_url,
      image_urls,
      passage_html,
      transcript,
      translation_vi,
      questions (
        id,
        group_id,
        question_number,
        content,
        options,
        correct_answer,
        explanation_vi,
        tags
      )
    `
    )
    .eq("test_id", attemptRow.test_id)
    .order("part_number", { ascending: true })
    .order("order_index", { ascending: true });

  if (selectedParts.length > 0) {
    groupsQuery = groupsQuery.in("part_number", selectedParts);
  }

  const [testResult, groupsResult] = await Promise.all([
    supabase
      .from("tests")
      .select("id, source_id, title, test_type, year, status, created_at")
      .eq("id", attemptRow.test_id)
      .single<ToeicTestDetail>(),
    groupsQuery.returns<RawGroupRow[]>(),
  ]);

  if (testResult.error || !testResult.data) {
    notFound();
  }

  const groups: ToeicQuestionGroup[] = (groupsResult.data ?? [])
    .map((g) => ({
      id: g.id,
      test_id: g.test_id,
      part_number: g.part_number,
      order_index: g.order_index,
      audio_url: g.audio_url,
      image_urls: Array.isArray(g.image_urls) ? g.image_urls : [],
      passage_html: g.passage_html,
      transcript: g.transcript,
      translation_vi: g.translation_vi,
      questions: (g.questions ?? [])
        .map(
          (q): ToeicQuestion => ({
            id: q.id,
            group_id: q.group_id,
            question_number: q.question_number,
            content: q.content,
            options: q.options ?? {},
            correct_answer: q.correct_answer,
            explanation_vi: q.explanation_vi,
            tags: Array.isArray(q.tags) ? q.tags : [],
          })
        )
        .sort((a, b) => a.question_number - b.question_number),
    }))
    .filter((g) => g.questions.length > 0)
    .sort((a, b) =>
      a.part_number !== b.part_number
        ? a.part_number - b.part_number
        : a.order_index - b.order_index
    );

  const normalizedAttempt: UserAttemptDetail = {
    ...attemptRow,
    selected_parts: selectedParts,
    user_answers:
      attemptRow.user_answers && typeof attemptRow.user_answers === "object"
        ? attemptRow.user_answers
        : {},
  };

  const breakdown = calculateToeicScore(
    groups,
    normalizedAttempt.user_answers,
    normalizedAttempt.mode
  );

  return (
    <>
      <Navbar userEmail={user.email ?? ""} />
      <ResultReviewClient
        attempt={normalizedAttempt}
        test={testResult.data}
        groups={groups}
        breakdown={breakdown}
      />
    </>
  );
}

export default function ResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải kết quả bài làm...</span>
          </div>
        </div>
      }
    >
      <ResultLoader params={params} />
    </Suspense>
  );
}

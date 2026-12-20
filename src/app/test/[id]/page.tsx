import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ExamRoomClient } from "@/components/exam/ExamRoomClient";
import type {
  ToeicQuestion,
  ToeicQuestionGroup,
  ToeicTestDetail,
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

async function ExamLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [testResult, groupsResult] = await Promise.all([
    supabase
      .from("tests")
      .select("id, source_id, title, test_type, year, status, created_at")
      .eq("id", id)
      .single<ToeicTestDetail>(),
    supabase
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
      .eq("test_id", id)
      .order("part_number", { ascending: true })
      .order("order_index", { ascending: true })
      .returns<RawGroupRow[]>(),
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

  return <ExamRoomClient test={testResult.data} allGroups={groups} />;
}

export default function TestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang chuẩn bị phòng thi...</span>
          </div>
        </div>
      }
    >
      <ExamLoader params={params} />
    </Suspense>
  );
}

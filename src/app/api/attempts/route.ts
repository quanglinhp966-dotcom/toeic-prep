import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { calculateToeicScore } from "@/lib/ets-scoring";
import type { ExamMode, ToeicQuestion, ToeicQuestionGroup } from "@/types/toeic";

interface SubmitAttemptBody {
  testId?: unknown;
  mode?: unknown;
  selectedParts?: unknown;
  userAnswers?: unknown;
  durationSeconds?: unknown;
}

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

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để nộp bài." },
        { status: 401 }
      );
    }

    let body: SubmitAttemptBody;
    try {
      body = (await request.json()) as SubmitAttemptBody;
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu nộp bài không hợp lệ." },
        { status: 400 }
      );
    }

    const testId = typeof body.testId === "string" ? body.testId.trim() : "";
    if (!testId) {
      return NextResponse.json(
        { error: "Thiếu mã đề thi (testId)." },
        { status: 400 }
      );
    }

    const mode: ExamMode =
      body.mode === "full_test" ? "full_test" : "practice";

    const selectedParts = Array.isArray(body.selectedParts)
      ? Array.from(
          new Set(
            body.selectedParts
              .map((p) => Number(p))
              .filter((p) => Number.isInteger(p) && p >= 1 && p <= 7)
          )
        ).sort((a, b) => a - b)
      : [];

    if (selectedParts.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 Part để chấm điểm." },
        { status: 400 }
      );
    }

    const userAnswers: Record<string, string> = {};
    if (
      body.userAnswers &&
      typeof body.userAnswers === "object" &&
      !Array.isArray(body.userAnswers)
    ) {
      for (const [key, val] of Object.entries(
        body.userAnswers as Record<string, unknown>
      )) {
        if (typeof val === "string" && val.trim() !== "") {
          userAnswers[key] = val.trim().toUpperCase();
        }
      }
    }

    const durationSeconds =
      typeof body.durationSeconds === "number" &&
      Number.isFinite(body.durationSeconds) &&
      body.durationSeconds >= 0
        ? Math.floor(body.durationSeconds)
        : 0;

    // Fetch authoritative questions from Supabase for server-side scoring
    const { data: groupRows, error: groupsError } = await supabase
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
      .eq("test_id", testId)
      .in("part_number", selectedParts)
      .order("part_number", { ascending: true })
      .order("order_index", { ascending: true })
      .returns<RawGroupRow[]>();

    if (groupsError) {
      return NextResponse.json(
        { error: `Không thể tải câu hỏi để chấm điểm: ${groupsError.message}` },
        { status: 500 }
      );
    }

    if (!groupRows || groupRows.length === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy câu hỏi nào cho các Part đã chọn." },
        { status: 404 }
      );
    }

    const normalizedGroups: ToeicQuestionGroup[] = groupRows.map((g) => ({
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
    }));

    const score = calculateToeicScore(normalizedGroups, userAnswers, mode);

    const { data: inserted, error: insertError } = await supabase
      .from("user_attempts")
      .insert({
        user_id: user.id,
        test_id: testId,
        mode,
        selected_parts: selectedParts,
        user_answers: userAnswers,
        listening_score: score.listeningScore,
        reading_score: score.readingScore,
        total_score: score.totalScore,
        duration_seconds: durationSeconds,
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError || !inserted) {
      return NextResponse.json(
        {
          error: `Không thể lưu kết quả bài làm: ${
            insertError?.message || "Lỗi không xác định."
          }`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ attemptId: inserted.id }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi hệ thống.";
    return NextResponse.json(
      { error: `Lỗi hệ thống khi nộp bài: ${message}` },
      { status: 500 }
    );
  }
}

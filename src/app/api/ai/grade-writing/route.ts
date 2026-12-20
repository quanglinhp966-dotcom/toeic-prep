import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractJsonFromText, generateGeminiText } from "@/lib/gemini";
import type {
  CriterionScore,
  WritingGradeResult,
  WritingTaskType,
} from "@/types/sw";

export const maxDuration = 60;

const VALID_TASKS = new Set<string>(["w_sentence", "w_email", "w_essay"]);

function normalizeCriterion(
  input: Partial<CriterionScore> | undefined,
  defaultMax = 50
): CriterionScore {
  const max =
    typeof input?.max_score === "number" && input.max_score > 0
      ? input.max_score
      : defaultMax;
  const rawScore = typeof input?.score === "number" ? input.score : 0;
  return {
    score: Math.max(0, Math.min(max, Math.round(rawScore))),
    max_score: max,
    comment_vi:
      typeof input?.comment_vi === "string" && input.comment_vi.trim()
        ? input.comment_vi.trim()
        : "Chưa có nhận xét chi tiết.",
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để chấm bài Writing." },
        { status: 401 }
      );
    }

    let body: {
      taskType?: unknown;
      prompt?: unknown;
      userResponse?: unknown;
    };
    try {
      body = (await request.json()) as {
        taskType?: unknown;
        prompt?: unknown;
        userResponse?: unknown;
      };
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const taskType =
      typeof body.taskType === "string" ? body.taskType.trim() : "";
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const userResponse =
      typeof body.userResponse === "string" ? body.userResponse.trim() : "";

    if (!VALID_TASKS.has(taskType)) {
      return NextResponse.json(
        { error: "Dạng bài Writing không hợp lệ." },
        { status: 400 }
      );
    }

    if (!prompt) {
      return NextResponse.json(
        { error: "Thiếu đề bài để đối chiếu chấm điểm." },
        { status: 400 }
      );
    }

    if (userResponse.length < 3) {
      return NextResponse.json(
        { error: "Bài viết quá ngắn. Vui lòng nhập nội dung bài làm của bạn." },
        { status: 400 }
      );
    }

    const taskLabelMap: Record<WritingTaskType, string> = {
      w_sentence: "Questions 1–5 (Viết câu mô tả tranh với 2 từ khóa)",
      w_email: "Questions 6–7 (Trả lời Email công sở với 3 yêu cầu)",
      w_essay: "Question 8 (Bài luận nêu quan điểm ~250–300 từ)",
    };

    const systemInstruction = `Bạn là giám khảo chấm thi TOEIC Writing theo rubric chuẩn ETS (thang 0–200).
Hãy chấm công tâm, chặt chẽ và trả về ĐÚNG 1 đối tượng JSON duy nhất theo cấu trúc:
{
  "estimated_score": <số nguyên 0..200>,
  "band_label": "<VD: Trung cấp khá — 150/200>",
  "criteria": {
    "grammar": { "score": <0..50>, "max_score": 50, "comment_vi": "<nhận xét ngắn gọn tiếng Việt>" },
    "vocabulary": { "score": <0..50>, "max_score": 50, "comment_vi": "<nhận xét ngắn gọn tiếng Việt>" },
    "coherence": { "score": <0..50>, "max_score": 50, "comment_vi": "<nhận xét ngắn gọn tiếng Việt>" },
    "task_completion": { "score": <0..50>, "max_score": 50, "comment_vi": "<nhận xét ngắn gọn tiếng Việt>" }
  },
  "corrections": [
    {
      "original": "<cụm/câu gốc bị lỗi trong bài người dùng>",
      "fixed": "<cách sửa đúng & tự nhiên hơn>",
      "reason_vi": "<giải thích ngắn gọn bằng tiếng Việt>"
    }
  ],
  "upgraded_sample": "<Bài viết mẫu nâng cấp ở mức 180–200 điểm dựa trên chính ý tưởng của người dùng>"
}
Không thêm văn bản ngoài JSON.`;

    const userPrompt = `Dạng bài: ${taskLabelMap[taskType as WritingTaskType]}

Đề bài:
${prompt}

Bài làm của học viên:
${userResponse}`;

    const { text, model } = await generateGeminiText({
      tier: "smart",
      systemInstruction,
      prompt: userPrompt,
      jsonMode: true,
      temperature: 0.2,
    });

    const parsed = extractJsonFromText<Partial<WritingGradeResult>>(text);
    const estimatedScore = Math.max(
      0,
      Math.min(200, Math.round(Number(parsed.estimated_score) || 0))
    );

    const result: WritingGradeResult = {
      estimated_score: estimatedScore,
      band_label:
        typeof parsed.band_label === "string" && parsed.band_label.trim()
          ? parsed.band_label.trim()
          : `Ước lượng — ${estimatedScore}/200`,
      criteria: {
        grammar: normalizeCriterion(parsed.criteria?.grammar),
        vocabulary: normalizeCriterion(parsed.criteria?.vocabulary),
        coherence: normalizeCriterion(parsed.criteria?.coherence),
        task_completion: normalizeCriterion(parsed.criteria?.task_completion),
      },
      corrections: Array.isArray(parsed.corrections)
        ? parsed.corrections
            .filter(
              (c) =>
                c &&
                typeof c.original === "string" &&
                typeof c.fixed === "string"
            )
            .map((c) => ({
              original: c.original.trim(),
              fixed: c.fixed.trim(),
              reason_vi:
                typeof c.reason_vi === "string" ? c.reason_vi.trim() : "",
            }))
        : [],
      upgraded_sample:
        typeof parsed.upgraded_sample === "string"
          ? parsed.upgraded_sample.trim()
          : "",
    };

    return NextResponse.json({ result, model });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi khi chấm bài Writing.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import type { Content } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { extractJsonFromText, generateGeminiText } from "@/lib/gemini";
import {
  MAX_SPEAKING_AUDIO_BYTES,
  type CriterionScore,
  type SpeakingGradeResult,
  type SpeakingTaskType,
} from "@/types/sw";

export const maxDuration = 60;

const VALID_TASKS = new Set<string>([
  "s_read_aloud",
  "s_respond_info",
  "s_opinion",
]);

function normalizeAudioMimeType(file: File): string {
  const rawMime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (
    rawMime === "audio/webm" ||
    rawMime === "audio/mp4" ||
    rawMime === "audio/mpeg" ||
    rawMime === "audio/wav" ||
    rawMime === "audio/ogg"
  ) {
    return rawMime;
  }
  if (rawMime === "audio/x-m4a" || rawMime === "audio/m4a") {
    return "audio/mp4";
  }
  if (rawMime === "audio/mp3") {
    return "audio/mpeg";
  }
  if (rawMime === "audio/x-wav" || rawMime === "audio/wave") {
    return "audio/wav";
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "wav") return "audio/wav";
  if (ext === "m4a" || ext === "mp4") return "audio/mp4";
  if (ext === "ogg") return "audio/ogg";
  return "audio/webm";
}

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
        { error: "Bạn cần đăng nhập để chấm bài Speaking." },
        { status: 401 }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu FormData không hợp lệ." },
        { status: 400 }
      );
    }

    const audioEntry = formData.get("audio");
    const taskType = String(formData.get("taskType") ?? "").trim();
    const prompt = String(formData.get("prompt") ?? "").trim();

    if (!VALID_TASKS.has(taskType)) {
      return NextResponse.json(
        { error: "Dạng bài Speaking không hợp lệ." },
        { status: 400 }
      );
    }

    if (!prompt) {
      return NextResponse.json(
        { error: "Thiếu đề bài để đối chiếu chấm điểm." },
        { status: 400 }
      );
    }

    if (!(audioEntry instanceof File) || audioEntry.size === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy file ghi âm hoặc file rỗng." },
        { status: 400 }
      );
    }

    if (audioEntry.size > MAX_SPEAKING_AUDIO_BYTES) {
      return NextResponse.json(
        {
          error:
            "File ghi âm vượt quá giới hạn tối đa 4MB. Vui lòng thu ngắn hơn (tối đa 75 giây) hoặc chọn file nhẹ hơn.",
        },
        { status: 413 }
      );
    }

    const mimeType = normalizeAudioMimeType(audioEntry);
    const arrayBuffer = await audioEntry.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");

    const taskLabelMap: Record<SpeakingTaskType, string> = {
      s_read_aloud: "Questions 1–2 (Read a Text Aloud)",
      s_respond_info: "Questions 5–7 (Respond to Questions — 30 giây)",
      s_opinion: "Question 11 (Express an Opinion — 60 giây)",
    };

    const systemInstruction = `Bạn là giám khảo chấm thi TOEIC Speaking chuẩn ETS (thang 0–200).
Hãy NGHE TRỰC TIẾP file âm thanh đính kèm (KHÔNG bịa nếu không nghe rõ) và đánh giá công tâm, chi tiết bằng tiếng Việt.
Trả về ĐÚNG 1 đối tượng JSON duy nhất theo cấu trúc:
{
  "transcript": "<Ghi chép chính xác những gì người học vừa nói bằng tiếng Anh>",
  "estimated_score": <số nguyên 0..200>,
  "band_label": "<VD: Trung cấp khá — 140/200>",
  "criteria": {
    "pronunciation": { "score": <0..50>, "max_score": 50, "comment_vi": "<Nhận xét phát âm, chỉ rõ các từ phát âm chưa rõ hoặc sai âm cuối nếu nghe thấy>" },
    "intonation_fluency": { "score": <0..50>, "max_score": 50, "comment_vi": "<Nhận xét ngữ điệu, trọng âm, ngắt nghỉ và độ trôi chảy>" },
    "grammar_vocab": { "score": <0..50>, "max_score": 50, "comment_vi": "<Nhận xét ngữ pháp và vốn từ>" },
    "relevance": { "score": <0..50>, "max_score": 50, "comment_vi": "<Nhận xét mức độ bám sát đề bài>" }
  },
  "tips_vi": [
    "<Gợi ý sửa ngay số 1>",
    "<Gợi ý sửa ngay số 2>",
    "<Gợi ý sửa ngay số 3>"
  ],
  "model_answer": "<Câu trả lời mẫu tự nhiên bằng tiếng Anh, kèm chú thích ngắn gọn về cụm từ ăn điểm hoặc lưu ý nhấn trọng âm>"
}
Không thêm văn bản ngoài JSON.`;

    const contents: Content[] = [
      {
        role: "user",
        parts: [
          {
            text: `Dạng bài: ${taskLabelMap[taskType as SpeakingTaskType]}\n\nĐề bài:\n${prompt}\n\nHãy nghe file ghi âm đính kèm và chấm điểm theo đúng JSON rubric.`,
          },
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
        ],
      },
    ];

    const { text, model } = await generateGeminiText({
      tier: "smart",
      systemInstruction,
      contents,
      jsonMode: true,
      temperature: 0.2,
    });

    const parsed = extractJsonFromText<Partial<SpeakingGradeResult>>(text);
    const estimatedScore = Math.max(
      0,
      Math.min(200, Math.round(Number(parsed.estimated_score) || 0))
    );

    const result: SpeakingGradeResult = {
      transcript:
        typeof parsed.transcript === "string"
          ? parsed.transcript.trim()
          : "(Không nghe rõ nội dung)",
      estimated_score: estimatedScore,
      band_label:
        typeof parsed.band_label === "string" && parsed.band_label.trim()
          ? parsed.band_label.trim()
          : `Ước lượng — ${estimatedScore}/200`,
      criteria: {
        pronunciation: normalizeCriterion(parsed.criteria?.pronunciation),
        intonation_fluency: normalizeCriterion(
          parsed.criteria?.intonation_fluency
        ),
        grammar_vocab: normalizeCriterion(parsed.criteria?.grammar_vocab),
        relevance: normalizeCriterion(parsed.criteria?.relevance),
      },
      tips_vi: Array.isArray(parsed.tips_vi)
        ? parsed.tips_vi
            .map((t) => String(t).trim())
            .filter(Boolean)
            .slice(0, 3)
        : [],
      model_answer:
        typeof parsed.model_answer === "string"
          ? parsed.model_answer.trim()
          : "",
    };

    return NextResponse.json({ result, model });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Đã xảy ra lỗi khi AI nghe và chấm bài Speaking.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

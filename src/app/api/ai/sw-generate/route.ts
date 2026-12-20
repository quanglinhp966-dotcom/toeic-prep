import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractJsonFromText, generateGeminiText } from "@/lib/gemini";
import type { GeneratedSwPrompt, SwSkill, SwTaskType } from "@/types/sw";

export const maxDuration = 60;

const VALID_WRITING_TASKS = new Set(["w_sentence", "w_email", "w_essay"]);
const VALID_SPEAKING_TASKS = new Set([
  "s_read_aloud",
  "s_respond_info",
  "s_opinion",
]);

function buildGenerationPrompt(skill: SwSkill, taskType: SwTaskType): string {
  if (skill === "writing") {
    if (taskType === "w_sentence") {
      return `Tạo 1 đề luyện TOEIC Writing Questions 1–5 (Viết 1 câu mô tả tranh).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Mô tả tranh — Văn phòng)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: viết 1 câu tiếng Anh duy nhất sử dụng đủ 2 từ khóa cho sẵn.",
  "prompt_text": "Mô tả chi tiết khung cảnh bức tranh bằng tiếng Anh (khoảng 2–3 câu rõ ràng để học viên hình dung chính xác tình huống).",
  "keywords": ["keyword1", "keyword2"],
  "suggested_seconds": 120
}
Chú ý: 2 từ khóa phải phổ biến trong TOEIC (ví dụ: 1 danh từ + 1 động từ/giới từ/liên từ).`;
    }

    if (taskType === "w_email") {
      return `Tạo 1 đề luyện TOEIC Writing Questions 6–7 (Trả lời Email công sở).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Phản hồi email về đơn hàng)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: đọc email và viết thư phản hồi đáp ứng đủ 3 yêu cầu.",
  "prompt_text": "Một email công sở hoàn chỉnh bằng tiếng Anh (gồm From, To, Subject, nội dung ~80–120 từ tự nhiên chuẩn ETS).",
  "requirements": [
    "Yêu cầu 1 cụ thể (bằng tiếng Anh, VD: Ask ONE question about...)",
    "Yêu cầu 2 cụ thể (bằng tiếng Anh, VD: Suggest ONE solution...)",
    "Yêu cầu 3 cụ thể (bằng tiếng Anh, VD: Confirm the schedule...)"
  ],
  "suggested_seconds": 600
}`;
    }

    return `Tạo 1 đề luyện TOEIC Writing Question 8 (Viết bài luận nêu quan điểm ~250–300 từ).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Bài luận — Làm việc từ xa)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: viết bài luận khoảng 250–300 từ nêu rõ quan điểm và dẫn chứng cụ thể.",
  "prompt_text": "Câu hỏi nghị luận chuẩn TOEIC Writing Q8 bằng tiếng Anh về môi trường công sở, công nghệ, giáo dục hoặc đời sống hiện đại.",
  "requirements": [
    "State your opinion clearly",
    "Give at least two specific reasons or examples",
    "Aim for 250–300 words"
  ],
  "suggested_seconds": 1800
}`;
  }

  // Speaking
  if (taskType === "s_read_aloud") {
    return `Tạo 1 đề luyện TOEIC Speaking Questions 1–2 (Read a Text Aloud).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Đọc thông báo hội nghị)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: đọc to đoạn văn sau rõ ràng, nhấn trọng âm và ngắt nghỉ tự nhiên tại dấu phẩy/chấm.",
  "prompt_text": "Một đoạn thông báo, quảng cáo hoặc tin nhắn công sở bằng tiếng Anh dài khoảng 60–80 từ chuẩn ETS (có tên riêng, số liệu/thời gian hoặc danh sách liệt kê để luyện ngữ điệu).",
  "suggested_seconds": 45
}`;
  }

  if (taskType === "s_respond_info") {
    return `Tạo 1 đề luyện TOEIC Speaking Questions 5–7 (Respond to Questions).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Phỏng vấn về thói quen mua sắm)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: trả lời tự nhiên trong khoảng 30 giây, đi thẳng vào câu hỏi và mở rộng thêm 1–2 chi tiết.",
  "prompt_text": "1 câu hỏi tình huống ngắn bằng tiếng Anh theo phong cách khảo sát/phỏng vấn TOEIC Speaking Q5–7 (gồm bối cảnh 1 câu + câu hỏi chính).",
  "suggested_seconds": 30
}`;
  }

  return `Tạo 1 đề luyện TOEIC Speaking Question 11 (Express an Opinion).
Trả về ĐÚNG 1 đối tượng JSON với cấu trúc:
{
  "title": "Tiêu đề ngắn bằng tiếng Việt (VD: Quan điểm về đào tạo trực tuyến)",
  "instructions": "Hướng dẫn tiếng Việt ngắn gọn: trình bày quan điểm trong 60 giây kèm ít nhất 2 lý do hoặc ví dụ cụ thể.",
  "prompt_text": "1 câu hỏi nêu quan điểm chuẩn TOEIC Speaking Q11 bằng tiếng Anh về chủ đề công sở hoặc xã hội.",
  "suggested_seconds": 60
}`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để tạo đề luyện tập." },
        { status: 401 }
      );
    }

    let body: { skill?: unknown; taskType?: unknown };
    try {
      body = (await request.json()) as { skill?: unknown; taskType?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const skill = body.skill as SwSkill;
    const taskType = body.taskType as SwTaskType;

    if (
      (skill !== "writing" && skill !== "speaking") ||
      (skill === "writing" && !VALID_WRITING_TASKS.has(taskType)) ||
      (skill === "speaking" && !VALID_SPEAKING_TASKS.has(taskType))
    ) {
      return NextResponse.json(
        { error: "Loại kỹ năng hoặc dạng bài không hợp lệ." },
        { status: 400 }
      );
    }

    const systemInstruction =
      "Bạn là chuyên gia biên soạn đề thi ETS TOEIC Speaking & Writing. Chỉ trả về đúng 1 đối tượng JSON hợp lệ theo yêu cầu, nội dung thực tế, đa dạng chủ đề.";

    const { text, model } = await generateGeminiText({
      tier: "smart",
      systemInstruction,
      prompt: buildGenerationPrompt(skill, taskType),
      jsonMode: true,
      temperature: 0.75,
    });

    const parsed = extractJsonFromText<GeneratedSwPrompt>(text);
    if (!parsed?.prompt_text) {
      return NextResponse.json(
        { error: "AI chưa tạo được đề bài hợp lệ. Vui lòng thử lại." },
        { status: 502 }
      );
    }

    const normalizedPrompt: GeneratedSwPrompt = {
      title: parsed.title || "Đề luyện tập TOEIC",
      instructions: parsed.instructions || "",
      prompt_text: parsed.prompt_text.trim(),
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map(String).slice(0, 2)
        : undefined,
      requirements: Array.isArray(parsed.requirements)
        ? parsed.requirements.map(String)
        : undefined,
      suggested_seconds:
        typeof parsed.suggested_seconds === "number"
          ? parsed.suggested_seconds
          : undefined,
    };

    return NextResponse.json({ prompt: normalizedPrompt, model });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo đề bằng AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

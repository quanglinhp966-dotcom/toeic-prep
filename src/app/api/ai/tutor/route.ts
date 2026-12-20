import { NextResponse } from "next/server";
import type { Content } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { generateGeminiText } from "@/lib/gemini";
import type { TutorChatMessage, TutorQuestionContext } from "@/types/vocab";

export const maxDuration = 60;

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để trò chuyện với Gia sư AI." },
        { status: 401 }
      );
    }

    let body: {
      questionContext?: TutorQuestionContext;
      messages?: TutorChatMessage[];
    };
    try {
      body = (await request.json()) as {
        questionContext?: TutorQuestionContext;
        messages?: TutorChatMessage[];
      };
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const ctx = body.questionContext;
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (!ctx || messages.length === 0) {
      return NextResponse.json(
        { error: "Thiếu ngữ cảnh câu hỏi hoặc nội dung tin nhắn." },
        { status: 400 }
      );
    }

    const optionsText = Object.entries(ctx.options ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `(${k}) ${v}`)
      .join("\n");

    const passageText = ctx.passageHtml ? stripHtml(ctx.passageHtml) : "";

    const contextSections = [
      `Part ${ctx.partNumber} — Câu hỏi số ${ctx.questionNumber}`,
      passageText ? `Đoạn văn:\n${passageText}` : "",
      ctx.transcript ? `Transcript:\n${ctx.transcript}` : "",
      ctx.content ? `Nội dung câu hỏi:\n${ctx.content}` : "",
      optionsText ? `Các phương án:\n${optionsText}` : "",
      `Đáp án người dùng chọn: ${ctx.userAnswer || "(Bỏ qua)"}`,
      `Đáp án đúng: ${ctx.correctAnswer}`,
      ctx.explanationVi ? `Lời giải có sẵn:\n${ctx.explanationVi}` : "",
    ].filter(Boolean);

    const systemInstruction = `Bạn là Gia sư luyện thi TOEIC tận tâm, trả lời bằng tiếng Việt ngắn gọn, trực diện, dễ hiểu.
Tập trung giải thích rõ từ khóa, cấu trúc ngữ pháp và bẫy từ vựng khiến người học dễ chọn nhầm.
Dùng xuống dòng hoặc gạch đầu dòng gọn gàng để dễ đọc trên ngăn kéo chat.

Ngữ cảnh câu hỏi đang thảo luận:
${contextSections.join("\n\n")}`;

    const contents: Content[] = messages
      .filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim() !== ""
      )
      .slice(-16)
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.trim() }],
      }));

    if (contents.length === 0) {
      return NextResponse.json(
        { error: "Nội dung tin nhắn không hợp lệ." },
        { status: 400 }
      );
    }

    const { text, model } = await generateGeminiText({
      tier: "smart",
      systemInstruction,
      contents,
      temperature: 0.4,
    });

    return NextResponse.json({ reply: text, model });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi khi gọi Gia sư AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

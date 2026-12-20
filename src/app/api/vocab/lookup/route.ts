import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractJsonFromText, generateGeminiText } from "@/lib/gemini";

export const maxDuration = 60;

interface LookupBody {
  word?: unknown;
  contextSentence?: unknown;
}

interface LookupResult {
  phonetic?: string;
  meaning_vi?: string;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để sử dụng tính năng tra từ." },
        { status: 401 }
      );
    }

    let body: LookupBody;
    try {
      body = (await request.json()) as LookupBody;
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const word = typeof body.word === "string" ? body.word.trim() : "";
    const contextSentence =
      typeof body.contextSentence === "string"
        ? body.contextSentence.trim()
        : "";

    if (!word) {
      return NextResponse.json(
        { error: "Vui lòng nhập từ hoặc cụm từ tiếng Anh." },
        { status: 400 }
      );
    }

    const systemInstruction = `Bạn là từ điển Anh–Việt chuyên cho luyện thi TOEIC.
Trả về ĐÚNG 1 đối tượng JSON duy nhất với 2 khóa:
- "phonetic": phiên âm quốc tế IPA (ví dụ: "/rɪˈkwaɪər/").
- "meaning_vi": nghĩa tiếng Việt ngắn gọn, sát ngữ cảnh tiếng Anh thương mại/câu ví dụ nếu có (tối đa khoảng 12 từ).
Không thêm giải thích ngoài JSON.`;

    const prompt = contextSentence
      ? `Từ/cụm từ: "${word}"\nCâu ngữ cảnh: "${contextSentence}"`
      : `Từ/cụm từ: "${word}"`;

    const { text } = await generateGeminiText({
      tier: "fast",
      systemInstruction,
      prompt,
      jsonMode: true,
      temperature: 0.1,
    });

    const parsed = extractJsonFromText<LookupResult>(text);
    const phonetic = (parsed.phonetic ?? "").trim();
    const meaningVi = (parsed.meaning_vi ?? "").trim();

    if (!meaningVi) {
      return NextResponse.json(
        { error: "AI chưa trả về được nghĩa tiếng Việt. Vui lòng thử lại." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      phonetic,
      meaning_vi: meaningVi,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Đã xảy ra lỗi khi tra từ bằng AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

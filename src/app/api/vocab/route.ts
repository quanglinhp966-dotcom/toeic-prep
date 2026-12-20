import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { SavedVocabItem } from "@/types/vocab";

interface CreateVocabBody {
  word?: unknown;
  phonetic?: unknown;
  meaning_vi?: unknown;
  context_sentence?: unknown;
}

const VOCAB_COLUMNS =
  "id, user_id, word, phonetic, meaning_vi, context_sentence, interval_days, next_review_at";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để xem sổ từ vựng." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from("saved_vocab")
      .select(VOCAB_COLUMNS)
      .eq("user_id", user.id)
      .order("next_review_at", { ascending: true })
      .returns<SavedVocabItem[]>();

    if (error) {
      return NextResponse.json(
        { error: `Không thể tải danh sách từ vựng: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ items: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi hệ thống.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để lưu từ vựng." },
        { status: 401 }
      );
    }

    let body: CreateVocabBody;
    try {
      body = (await request.json()) as CreateVocabBody;
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const word = typeof body.word === "string" ? body.word.trim() : "";
    const phonetic =
      typeof body.phonetic === "string" ? body.phonetic.trim() : null;
    const meaningVi =
      typeof body.meaning_vi === "string" ? body.meaning_vi.trim() : "";
    const contextSentence =
      typeof body.context_sentence === "string"
        ? body.context_sentence.trim()
        : null;

    if (!word) {
      return NextResponse.json(
        { error: "Thiếu từ tiếng Anh cần lưu." },
        { status: 400 }
      );
    }

    if (!meaningVi) {
      return NextResponse.json(
        { error: "Thiếu nghĩa tiếng Việt của từ." },
        { status: 400 }
      );
    }

    // Check case-insensitive duplicate for this user
    const escapedWord = word.replace(/[%_\\]/g, "\\$&");
    const { data: existingRows, error: findError } = await supabase
      .from("saved_vocab")
      .select(VOCAB_COLUMNS)
      .eq("user_id", user.id)
      .ilike("word", escapedWord)
      .limit(1)
      .returns<SavedVocabItem[]>();

    if (findError) {
      return NextResponse.json(
        { error: `Không thể kiểm tra từ trùng: ${findError.message}` },
        { status: 500 }
      );
    }

    const existing = existingRows?.[0];
    if (existing) {
      const { data: updated, error: updateError } = await supabase
        .from("saved_vocab")
        .update({
          word,
          phonetic: phonetic || existing.phonetic,
          meaning_vi: meaningVi,
          context_sentence: contextSentence || existing.context_sentence,
        })
        .eq("id", existing.id)
        .eq("user_id", user.id)
        .select(VOCAB_COLUMNS)
        .single<SavedVocabItem>();

      if (updateError || !updated) {
        return NextResponse.json(
          {
            error: `Không thể cập nhật từ đã lưu: ${
              updateError?.message || "Lỗi không xác định."
            }`,
          },
          { status: 500 }
        );
      }

      return NextResponse.json({ item: updated, updated: true }, { status: 200 });
    }

    const nextReviewAt = new Date(Date.now() + 86_400_000).toISOString();
    const { data: inserted, error: insertError } = await supabase
      .from("saved_vocab")
      .insert({
        user_id: user.id,
        word,
        phonetic: phonetic || null,
        meaning_vi: meaningVi,
        context_sentence: contextSentence || null,
        interval_days: 1,
        next_review_at: nextReviewAt,
      })
      .select(VOCAB_COLUMNS)
      .single<SavedVocabItem>();

    if (insertError || !inserted) {
      return NextResponse.json(
        {
          error: `Không thể lưu từ mới: ${
            insertError?.message || "Lỗi không xác định."
          }`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ item: inserted, updated: false }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi hệ thống.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

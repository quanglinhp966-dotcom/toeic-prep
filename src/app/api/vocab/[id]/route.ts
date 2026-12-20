import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { SavedVocabItem, SrsRating } from "@/types/vocab";

const VOCAB_COLUMNS =
  "id, user_id, word, phonetic, meaning_vi, context_sentence, interval_days, next_review_at";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để cập nhật tiến độ ôn tập." },
        { status: 401 }
      );
    }

    let body: { rating?: unknown };
    try {
      body = (await request.json()) as { rating?: unknown };
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const rating = body.rating as SrsRating;
    if (rating !== "again" && rating !== "good" && rating !== "easy") {
      return NextResponse.json(
        { error: "Mức đánh giá không hợp lệ (chỉ chấp nhận again/good/easy)." },
        { status: 400 }
      );
    }

    const { data: currentRow, error: fetchError } = await supabase
      .from("saved_vocab")
      .select(VOCAB_COLUMNS)
      .eq("id", id)
      .eq("user_id", user.id)
      .single<SavedVocabItem>();

    if (fetchError || !currentRow) {
      return NextResponse.json(
        { error: "Không tìm thấy từ vựng này." },
        { status: 404 }
      );
    }

    const currentInterval = Math.max(1, currentRow.interval_days || 1);
    let nextInterval = 1;
    if (rating === "again") {
      nextInterval = 1;
    } else if (rating === "good") {
      nextInterval = Math.max(2, currentInterval * 2);
    } else if (rating === "easy") {
      nextInterval = Math.max(4, currentInterval * 3);
    }

    const nextReviewAt = new Date(
      Date.now() + nextInterval * 86_400_000
    ).toISOString();

    const { data: updated, error: updateError } = await supabase
      .from("saved_vocab")
      .update({
        interval_days: nextInterval,
        next_review_at: nextReviewAt,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select(VOCAB_COLUMNS)
      .single<SavedVocabItem>();

    if (updateError || !updated) {
      return NextResponse.json(
        {
          error: `Không thể cập nhật lịch ôn tập: ${
            updateError?.message || "Lỗi không xác định."
          }`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ item: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi hệ thống.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để xóa từ vựng." },
        { status: 401 }
      );
    }

    const { error } = await supabase
      .from("saved_vocab")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json(
        { error: `Không thể xóa từ vựng: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Lỗi hệ thống.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

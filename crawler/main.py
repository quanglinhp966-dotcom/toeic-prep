from __future__ import annotations

import argparse
import html
import sys
import traceback
from pathlib import Path

from dotenv import load_dotenv

# Ensure `crawler/` is on sys.path regardless of working directory
CRAWLER_DIR = Path(__file__).resolve().parent
if str(CRAWLER_DIR) not in sys.path:
    sys.path.insert(0, str(CRAWLER_DIR))

from adapters.sample_adapter import fetch_sample_tests  # noqa: E402
from adapters.web_adapter import fetch_web_tests  # noqa: E402
from ai_enricher import enrich_test  # noqa: E402
from db_writer import get_existing_source_ids, save_test  # noqa: E402
from models import RawTest  # noqa: E402
from notifier import send_telegram_message  # noqa: E402
from storage_uploader import upload_test_media  # noqa: E402


def run_pipeline(mode: str, limit: int = 1) -> None:
    print(f"=== Bắt đầu TOEIC Auto-Sync Bot (mode={mode}, limit={limit}) ===")

    existing_ids = get_existing_source_ids()
    print(f"[Main] Hiện có {len(existing_ids)} bộ đề trong Supabase.")

    raw_tests: list[RawTest]
    if mode == "sample":
        raw_tests = fetch_sample_tests()
    elif mode == "web":
        raw_tests = fetch_web_tests(existing_ids, limit=limit)
    else:
        raise ValueError(f"Mode không hợp lệ: {mode}")

    pending_tests = [t for t in raw_tests if t.source_id not in existing_ids] if mode == "sample" else raw_tests

    if not pending_tests:
        summary = (
            f"ℹ️ <b>TOEIC Bot ({mode})</b>\n"
            f"Không có đề thi mới cần nạp."
        )
        send_telegram_message(summary)
        return

    succeeded: list[str] = []
    failed: list[str] = []

    for test in pending_tests:
        parts_present = sorted({g.part_number for g in test.groups})
        total_q = sum(len(g.questions) for g in test.groups)
        listening_groups = [g for g in test.groups if 1 <= g.part_number <= 4]
        transcript_groups = [
            g for g in listening_groups if g.transcript and g.transcript.strip()
        ]
        print(
            f"\n--- Xử lý đề: {test.title} ({test.source_id}) ---\n"
            f"    Parts: {parts_present} | Tổng: {len(test.groups)} nhóm, {total_q} câu | "
            f"Transcript nghe: {len(transcript_groups)}/{len(listening_groups)} nhóm"
        )
        try:
            print("[1/3] Đang tải và upload media lên Supabase Storage (có cache URL)...")
            test_with_media, media_stats = upload_test_media(test)

            print("[2/3] Đang làm giàu dịch & giải thích bằng Gemini...")
            enriched_test = enrich_test(test_with_media)

            print("[3/3] Đang lưu trọn bộ đề vào Supabase Database...")
            test_id = save_test(enriched_test)

            print(
                f"[Main] Thành công! test_id={test_id}, "
                f"{len(enriched_test.groups)} nhóm, {total_q} câu hỏi | "
                f"Audio mới: {media_stats['audio_uploaded']} (cache: {media_stats['audio_reused']}), "
                f"Ảnh mới: {media_stats['images_uploaded']} (cache: {media_stats['images_reused']})"
            )
            succeeded.append(
                f"• <b>{html.escape(enriched_test.title)}</b> "
                f"(<code>{html.escape(enriched_test.source_id)}</code> - {total_q} câu, "
                f"Parts {parts_present[0]}–{parts_present[-1]})"
            )
        except Exception as exc:
            err_msg = f"{test.source_id}: {exc}"
            print(f"[Main] LỖI khi xử lý {err_msg}")
            traceback.print_exc()
            failed.append(
                f"• <code>{html.escape(test.source_id)}</code>: {html.escape(str(exc))}"
            )

    lines = [f"🤖 <b>Báo cáo TOEIC Auto-Sync ({mode})</b>"]
    if succeeded:
        lines.append(f"\n✅ <b>Thành công ({len(succeeded)}):</b>")
        lines.extend(succeeded)
    if failed:
        lines.append(f"\n❌ <b>Thất bại ({len(failed)}):</b>")
        lines.extend(failed)

    send_telegram_message("\n".join(lines))

    if failed and not succeeded:
        sys.exit(1)


def main() -> None:
    load_dotenv(CRAWLER_DIR / ".env")

    parser = argparse.ArgumentParser(
        description="Bot tự động nạp và làm giàu đề thi TOEIC vào Supabase."
    )
    parser.add_argument(
        "--mode",
        choices=["sample", "web"],
        default="sample",
        help="Chế độ chạy: 'sample' (đề mẫu ETS demo) hoặc 'web' (cào từ CRAWLER_SOURCE_URL).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=1,
        help="Số lượng đề tối đa nạp mỗi lần chạy ở chế độ web (mặc định: 1).",
    )
    args = parser.parse_args()

    try:
        run_pipeline(args.mode, limit=max(1, args.limit))
    except Exception as exc:
        tb_short = traceback.format_exc()[-1500:]
        error_report = (
            f"🚨 <b>TOEIC Bot gặp lỗi nghiêm trọng (mode={args.mode})</b>\n"
            f"<b>Lỗi:</b> <code>{html.escape(str(exc))}</code>\n"
            f"<pre>{html.escape(tb_short)}</pre>"
        )
        send_telegram_message(error_report)
        raise


if __name__ == "__main__":
    main()

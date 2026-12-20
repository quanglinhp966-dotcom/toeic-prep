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


def run_pipeline(mode: str) -> None:
    print(f"=== Bắt đầu TOEIC Auto-Sync Bot (mode={mode}) ===")

    existing_ids = get_existing_source_ids()
    print(f"[Main] Hiện có {len(existing_ids)} bộ đề trong Supabase.")

    raw_tests: list[RawTest]
    if mode == "sample":
        raw_tests = fetch_sample_tests()
    elif mode == "web":
        raw_tests = fetch_web_tests(existing_ids)
    else:
        raise ValueError(f"Mode không hợp lệ: {mode}")

    pending_tests = [t for t in raw_tests if t.source_id not in existing_ids]

    if not pending_tests:
        summary = (
            f"ℹ️ <b>TOEIC Bot ({mode})</b>\n"
            f"Không có đề thi mới cần nạp (đã bỏ qua {len(raw_tests)} đề trùng source_id)."
        )
        send_telegram_message(summary)
        return

    succeeded: list[str] = []
    failed: list[str] = []

    for test in pending_tests:
        print(f"\n--- Xử lý đề: {test.title} ({test.source_id}) ---")
        try:
            print("[1/3] Đang tải và upload media lên Supabase Storage...")
            test_with_media = upload_test_media(test)

            print("[2/3] Đang làm giàu dịch & giải thích bằng Gemini...")
            enriched_test = enrich_test(test_with_media)

            print("[3/3] Đang lưu trọn bộ đề vào Supabase Database...")
            test_id = save_test(enriched_test)

            total_q = sum(len(g.questions) for g in enriched_test.groups)
            print(
                f"[Main] Thành công! test_id={test_id}, "
                f"{len(enriched_test.groups)} nhóm, {total_q} câu hỏi."
            )
            succeeded.append(
                f"• <b>{html.escape(enriched_test.title)}</b> "
                f"(<code>{html.escape(enriched_test.source_id)}</code> - {total_q} câu)"
            )
        except Exception as exc:
            err_msg = f"{test.source_id}: {exc}"
            print(f"[Main] LỖI khi xử lý {err_msg}")
            traceback.print_exc()
            failed.append(f"• <code>{html.escape(test.source_id)}</code>: {html.escape(str(exc))}")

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
        help="Chế độ chạy: 'sample' (đề mẫu ETS demo) hoặc 'web' (cào từ sources.json).",
    )
    args = parser.parse_args()

    try:
        run_pipeline(args.mode)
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

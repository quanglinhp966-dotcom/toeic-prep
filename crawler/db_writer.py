from __future__ import annotations

import os
from typing import Iterable, Optional

from supabase import Client, create_client

from models import RawTest


def get_supabase_admin() -> Client:
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not service_role_key:
        raise RuntimeError(
            "Thiếu biến môi trường SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY."
        )
    return create_client(supabase_url, service_role_key)


def get_existing_source_ids(
    source_ids: Optional[Iterable[str]] = None,
    supabase: Optional[Client] = None,
) -> set[str]:
    """Return the set of `source_id` values that already exist in `tests`."""
    client = supabase or get_supabase_admin()
    query = client.table("tests").select("source_id")

    if source_ids is not None:
        id_list = [sid for sid in source_ids if sid]
        if not id_list:
            return set()
        query = query.in_("source_id", id_list)

    response = query.execute()
    rows = response.data or []
    return {row["source_id"] for row in rows if row.get("source_id")}


def save_test(test: RawTest, supabase: Optional[Client] = None) -> str:
    """Persist a full RawTest into `tests` -> `question_groups` -> `questions`.

    If an error occurs after creating the `tests` record, deletes that `tests`
    record so ON DELETE CASCADE removes any partial child records cleanly.
    Returns the created test UUID.
    """
    client = supabase or get_supabase_admin()

    test_payload = {
        "source_id": test.source_id,
        "title": test.title,
        "test_type": test.test_type,
        "year": test.year,
        "status": test.status,
    }

    test_res = client.table("tests").insert(test_payload).execute()
    if not test_res.data:
        raise RuntimeError(f"Không thể tạo bản ghi tests cho source_id={test.source_id}")

    test_id: str = test_res.data[0]["id"]

    try:
        for group in test.groups:
            group_payload = {
                "test_id": test_id,
                "part_number": group.part_number,
                "order_index": group.order_index,
                "audio_url": group.audio_url,
                "image_urls": group.image_urls,
                "passage_html": group.passage_html,
                "transcript": group.transcript,
                "translation_vi": group.translation_vi,
            }

            group_res = client.table("question_groups").insert(group_payload).execute()
            if not group_res.data:
                raise RuntimeError(
                    f"Không thể tạo question_groups (part={group.part_number}, order={group.order_index})"
                )

            group_id: str = group_res.data[0]["id"]

            questions_payload = [
                {
                    "group_id": group_id,
                    "question_number": q.question_number,
                    "content": q.content,
                    "options": q.options,
                    "correct_answer": q.correct_answer,
                    "explanation_vi": q.explanation_vi,
                    "tags": q.tags,
                }
                for q in group.questions
            ]

            q_res = client.table("questions").insert(questions_payload).execute()
            if not q_res.data:
                raise RuntimeError(
                    f"Không thể tạo questions cho group_id={group_id}"
                )

        return test_id

    except Exception:
        # Roll back the parent test record; ON DELETE CASCADE cleans up groups & questions.
        try:
            client.table("tests").delete().eq("id", test_id).execute()
            print(
                f"[DB Writer] Đã hoàn tác (xóa) test id={test_id} "
                f"(source_id={test.source_id}) do phát sinh lỗi."
            )
        except Exception as cleanup_err:
            print(
                f"[DB Writer] Cảnh báo: không thể xóa test id={test_id} khi hoàn tác: {cleanup_err}"
            )
        raise

from __future__ import annotations

import json
import os
import time
from typing import Optional

from google import genai
from google.genai import types

from models import (
    ALLOWED_TAGS,
    BatchEnrichmentResponse,
    RawQuestionGroup,
    RawTest,
)

DEFAULT_SLEEP_SECONDS = 2.0
MAX_RETRIES = 3
FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
]

SYSTEM_INSTRUCTION = f"""Bạn là một gia sư luyện thi TOEIC giàu kinh nghiệm, giải thích súc tích, chính xác và dễ hiểu bằng tiếng Việt.

Nhiệm vụ của bạn với mỗi nhóm câu hỏi TOEIC trong batch đầu vào:
1. `translation_vi`:
   - Nếu có `transcript` (Part 1-4) hoặc `passage_html` (Part 6-7), hãy dịch toàn bộ nội dung sang tiếng Việt tự nhiên, mượt mà, giữ đúng ngữ cảnh tiếng Anh thương mại (bỏ qua thẻ HTML khi dịch, xuống dòng rõ ràng theo đoạn/lượt thoại).
   - Nếu KHÔNG có cả `transcript` lẫn `passage_html` (ví dụ Part 5, hoặc bài nghe Part 3-4 chưa có transcript nguồn), trả về `null` — KHÔNG được bịa transcript.
2. `questions`: Với mỗi câu hỏi trong nhóm:
   - `question_number`: Giữ nguyên số thứ tự câu hỏi.
   - `explanation_vi`: Viết giải thích ngắn gọn (1-3 câu) kiểu gia sư TOEIC:
     * Chỉ ra từ khóa, cấu trúc ngữ pháp hoặc thông tin dẫn chứng quyết định đáp án đúng.
     * Nếu là bài nghe không có transcript nguồn, hãy giải thích ngắn gọn nghĩa câu hỏi/đáp án đúng và gợi ý từ khóa cần nghe bắt ý.
   - `tags`: Chọn từ 1 đến 2 tag phù hợp nhất CHỈ từ danh sách cố định sau:
     {", ".join(ALLOWED_TAGS)}

Chỉ trả về JSON hợp lệ theo đúng schema yêu cầu."""


def _is_retryable_overload(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        "429" in msg
        or "503" in msg
        or "unavailable" in msg
        or "resource_exhausted" in msg
        or "rate limit" in msg
        or "quota" in msg
        or "high demand" in msg
    )


def _is_not_found_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "404" in msg or "not found" in msg


def _is_auth_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        "401" in msg
        or "unauthenticated" in msg
        or "api key not valid" in msg
    )


def _get_genai_client_and_models() -> tuple[genai.Client, list[str]]:
    os.environ.pop("GOOGLE_API_KEY", None)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Thiếu biến môi trường GEMINI_API_KEY.")
    preferred = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )
    models: list[str] = [preferred]
    for m in FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return genai.Client(api_key=api_key), models


def _build_batch_payload(
    indexed_groups: list[tuple[int, RawQuestionGroup]],
) -> str:
    payload = []
    for idx, group in indexed_groups:
        payload.append(
            {
                "group_index": idx,
                "part_number": group.part_number,
                "transcript": group.transcript,
                "passage_html": group.passage_html,
                "questions": [
                    {
                        "question_number": q.question_number,
                        "content": q.content,
                        "options": q.options,
                        "correct_answer": q.correct_answer,
                    }
                    for q in group.questions
                ],
            }
        )
    return json.dumps(payload, ensure_ascii=False, indent=2)


def _call_gemini_with_retry(
    client: genai.Client,
    models: list[str],
    prompt: str,
    max_retries: int = MAX_RETRIES,
) -> tuple[BatchEnrichmentResponse, str]:
    last_error: Optional[Exception] = None

    for model_name in models:
        for attempt in range(1, max_retries + 1):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_INSTRUCTION,
                        response_mime_type="application/json",
                        response_schema=BatchEnrichmentResponse,
                        temperature=0.2,
                    ),
                )

                if getattr(response, "parsed", None) is not None:
                    parsed = response.parsed
                    if isinstance(parsed, BatchEnrichmentResponse):
                        return parsed, model_name
                    return (
                        BatchEnrichmentResponse.model_validate(parsed),
                        model_name,
                    )

                raw_text = (response.text or "").strip()
                if not raw_text:
                    raise ValueError("Gemini trả về nội dung rỗng.")
                return (
                    BatchEnrichmentResponse.model_validate_json(raw_text),
                    model_name,
                )

            except Exception as exc:
                last_error = exc
                if _is_auth_error(exc):
                    raise RuntimeError(
                        f"GEMINI_API_KEY không hợp lệ hoặc bị từ chối xác thực: {exc}"
                    ) from exc
                if _is_not_found_error(exc):
                    print(
                        f"[AI Enricher] Model {model_name} không tồn tại (404), chuyển fallback..."
                    )
                    break
                if _is_retryable_overload(exc) and attempt < max_retries:
                    backoff = 4 * (2 ** (attempt - 1))  # 4s, 8s
                    print(
                        f"[AI Enricher] Model {model_name} gặp 429/503 (lần {attempt}/{max_retries}). "
                        f"Đợi {backoff}s..."
                    )
                    time.sleep(backoff)
                    continue
                if attempt < max_retries:
                    backoff = 2 * attempt
                    print(
                        f"[AI Enricher] Lỗi tạm thời trên {model_name} (lần {attempt}/{max_retries}): {exc}. "
                        f"Thử lại sau {backoff}s..."
                    )
                    time.sleep(backoff)
                    continue
                print(
                    f"[AI Enricher] Hết lượt thử với {model_name}, chuyển model dự phòng..."
                )
                break

    raise RuntimeError(
        f"Gemini enrichment thất bại trên tất cả model ({models}): {last_error}"
    ) from last_error


def _sanitize_tags(raw_tags: list[str], part_number: int) -> list[str]:
    allowed_set = set(ALLOWED_TAGS)
    valid = [t for t in raw_tags if t in allowed_set]
    if valid:
        return valid[:2]

    prefix = f"part{part_number}_"
    for tag in ALLOWED_TAGS:
        if tag.startswith(prefix):
            return [tag]
    return [ALLOWED_TAGS[0]]


def _is_compact_group(group: RawQuestionGroup) -> bool:
    """Short single-question groups (Part 1, 2, 5) can be batched more densely."""
    return (
        len(group.questions) <= 1
        and not group.passage_html
        and len(group.transcript or "") < 400
    )


def _create_smart_batches(
    groups: list[RawQuestionGroup],
    compact_batch_size: int = 8,
    standard_batch_size: int = 3,
) -> list[list[tuple[int, RawQuestionGroup]]]:
    batches: list[list[tuple[int, RawQuestionGroup]]] = []
    cur_batch: list[tuple[int, RawQuestionGroup]] = []
    cur_compact: Optional[bool] = None

    for idx, group in enumerate(groups):
        compact = _is_compact_group(group)
        max_len = compact_batch_size if compact else standard_batch_size
        if cur_batch and (cur_compact != compact or len(cur_batch) >= max_len):
            batches.append(cur_batch)
            cur_batch = []
        cur_batch.append((idx, group))
        cur_compact = compact

    if cur_batch:
        batches.append(cur_batch)
    return batches


def enrich_test(
    test: RawTest,
    sleep_seconds: float = DEFAULT_SLEEP_SECONDS,
) -> RawTest:
    """Enrich all question groups in a RawTest using smart batching and Gemini Structured Output."""
    client, models = _get_genai_client_and_models()
    batches = _create_smart_batches(test.groups)
    total_batches = len(batches)
    enriched_groups: list[RawQuestionGroup] = list(test.groups)

    for b_idx, indexed_batch in enumerate(batches, start=1):
        start_num = indexed_batch[0][0] + 1
        end_num = indexed_batch[-1][0] + 1
        print(
            f"[AI Enricher] Batch {b_idx}/{total_batches} "
            f"(nhóm {start_num}..{end_num}/{len(test.groups)}, {len(indexed_batch)} nhóm)..."
        )

        prompt = (
            "Hãy dịch (nếu có transcript/passage_html) và viết giải thích chi tiết bằng tiếng Việt "
            "cho batch nhóm câu hỏi TOEIC sau:\n\n" + _build_batch_payload(indexed_batch)
        )

        result, used_model = _call_gemini_with_retry(client, models, prompt)
        if b_idx == 1:
            print(f"[AI Enricher] Sử dụng model: {used_model}")

        result_by_index = {g.group_index: g for g in result.groups}

        for idx, original_group in indexed_batch:
            enriched = result_by_index.get(idx)
            if not enriched:
                continue

            q_map = {q.question_number: q for q in enriched.questions}
            updated_questions = []
            for q in original_group.questions:
                eq = q_map.get(q.question_number)
                if eq:
                    updated_questions.append(
                        q.model_copy(
                            update={
                                "explanation_vi": eq.explanation_vi.strip(),
                                "tags": _sanitize_tags(
                                    eq.tags, original_group.part_number
                                ),
                            }
                        )
                    )
                else:
                    updated_questions.append(q)

            has_source_text = bool(
                (original_group.transcript and original_group.transcript.strip())
                or (
                    original_group.passage_html
                    and original_group.passage_html.strip()
                )
            )
            enriched_groups[idx] = original_group.model_copy(
                update={
                    "translation_vi": (
                        enriched.translation_vi.strip()
                        if has_source_text and enriched.translation_vi
                        else original_group.translation_vi
                    ),
                    "questions": updated_questions,
                }
            )

        if b_idx < total_batches and sleep_seconds > 0:
            time.sleep(sleep_seconds)

    return test.model_copy(update={"groups": enriched_groups})

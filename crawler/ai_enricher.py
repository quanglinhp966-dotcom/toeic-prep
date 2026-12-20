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

DEFAULT_BATCH_SIZE = 2
DEFAULT_SLEEP_SECONDS = 4.0
MAX_RETRIES = 3

SYSTEM_INSTRUCTION = f"""Bạn là một gia sư luyện thi TOEIC giàu kinh nghiệm, giải thích súc tích, chính xác và dễ hiểu bằng tiếng Việt.

Nhiệm vụ của bạn với mỗi nhóm câu hỏi TOEIC trong batch đầu vào:
1. `translation_vi`:
   - Nếu có `transcript` (Part 1-4) hoặc `passage_html` (Part 6-7), hãy dịch toàn bộ nội dung sang tiếng Việt tự nhiên, mượt mà, giữ đúng ngữ cảnh tiếng Anh thương mại (bỏ qua thẻ HTML khi dịch, có thể xuống dòng rõ ràng theo đoạn/lượt thoại).
   - Nếu không có cả `transcript` lẫn `passage_html` (ví dụ Part 5), trả về `null`.
2. `questions`: Với mỗi câu hỏi trong nhóm:
   - `question_number`: Giữ nguyên số thứ tự câu hỏi.
   - `explanation_vi`: Viết giải thích ngắn gọn (2-4 câu) kiểu gia sư TOEIC:
     * Chỉ ra từ khóa, cấu trúc ngữ pháp hoặc thông tin dẫn chứng quyết định đáp án đúng.
     * Giải thích ngắn gọn bẫy/lý do loại các phương án nhiễu.
   - `tags`: Chọn từ 1 đến 2 tag phù hợp nhất CHỈ từ danh sách cố định sau:
     {", ".join(ALLOWED_TAGS)}

Chỉ trả về JSON hợp lệ theo đúng schema yêu cầu."""


def _is_rate_limit_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return (
        "429" in msg
        or "503" in msg
        or "unavailable" in msg
        or "resource_exhausted" in msg
        or "rate limit" in msg
        or "quota" in msg
    )


def _get_genai_client() -> tuple[genai.Client, str]:
    os.environ.pop("GOOGLE_API_KEY", None)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Thiếu biến môi trường GEMINI_API_KEY.")
    model_name = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    return genai.Client(api_key=api_key), model_name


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
    model_name: str,
    prompt: str,
    max_retries: int = MAX_RETRIES,
) -> BatchEnrichmentResponse:
    last_error: Optional[Exception] = None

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
                    return parsed
                return BatchEnrichmentResponse.model_validate(parsed)

            raw_text = (response.text or "").strip()
            if not raw_text:
                raise ValueError("Gemini trả về nội dung rỗng.")
            return BatchEnrichmentResponse.model_validate_json(raw_text)

        except Exception as exc:
            last_error = exc
            err_lower = str(exc).lower()
            if "401" in err_lower or "unauthenticated" in err_lower or "api key not valid" in err_lower:
                raise RuntimeError(
                    f"GEMINI_API_KEY không hợp lệ hoặc bị từ chối xác thực: {exc}"
                ) from exc
            if _is_rate_limit_error(exc) and attempt < max_retries:
                backoff = 5 * (2 ** (attempt - 1))  # 5s, 10s, 20s
                print(
                    f"[AI Enricher] Gặp lỗi 429 Rate Limit (lần {attempt}/{max_retries}). "
                    f"Đợi {backoff}s trước khi thử lại..."
                )
                time.sleep(backoff)
                continue
            if attempt < max_retries:
                backoff = 3 * attempt
                print(
                    f"[AI Enricher] Lỗi tạm thời (lần {attempt}/{max_retries}): {exc}. "
                    f"Thử lại sau {backoff}s..."
                )
                time.sleep(backoff)
                continue
            break

    raise RuntimeError(
        f"Gemini enrichment thất bại sau {max_retries} lần thử: {last_error}"
    ) from last_error


def _sanitize_tags(raw_tags: list[str], part_number: int) -> list[str]:
    allowed_set = set(ALLOWED_TAGS)
    valid = [t for t in raw_tags if t in allowed_set]
    if valid:
        return valid[:2]

    # Fallback tag matching the part number
    prefix = f"part{part_number}_"
    for tag in ALLOWED_TAGS:
        if tag.startswith(prefix):
            return [tag]
    return [ALLOWED_TAGS[0]]


def enrich_test(
    test: RawTest,
    batch_size: int = DEFAULT_BATCH_SIZE,
    sleep_seconds: float = DEFAULT_SLEEP_SECONDS,
) -> RawTest:
    """Enrich all question groups in a RawTest using Gemini Structured Output."""
    batch_size = max(1, min(3, batch_size))
    client, model_name = _get_genai_client()

    total_groups = len(test.groups)
    enriched_groups: list[RawQuestionGroup] = list(test.groups)

    for start in range(0, total_groups, batch_size):
        end = min(start + batch_size, total_groups)
        indexed_batch = [(i, test.groups[i]) for i in range(start, end)]

        print(
            f"[AI Enricher] Đang xử lý batch nhóm {start + 1}..{end}/{total_groups} "
            f"(model={model_name})..."
        )

        prompt = (
            "Hãy dịch và viết giải thích chi tiết bằng tiếng Việt cho batch nhóm câu hỏi TOEIC sau:\n\n"
            + _build_batch_payload(indexed_batch)
        )

        result = _call_gemini_with_retry(client, model_name, prompt)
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
                                "tags": _sanitize_tags(eq.tags, original_group.part_number),
                            }
                        )
                    )
                else:
                    updated_questions.append(q)

            enriched_groups[idx] = original_group.model_copy(
                update={
                    "translation_vi": (
                        enriched.translation_vi.strip()
                        if enriched.translation_vi
                        else original_group.translation_vi
                    ),
                    "questions": updated_questions,
                }
            )

        if end < total_groups and sleep_seconds > 0:
            time.sleep(sleep_seconds)

    return test.model_copy(update={"groups": enriched_groups})

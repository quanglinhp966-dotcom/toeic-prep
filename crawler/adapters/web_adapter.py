from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from google import genai
from google.genai import types
from playwright.sync_api import sync_playwright

from models import RawQuestion, RawQuestionGroup, RawTest

MAX_TESTS_PER_RUN = 2
SOURCES_FILE = Path(__file__).resolve().parent.parent / "sources.json"


def _load_sources_config() -> tuple[int, list[dict[str, Any]]]:
    if not SOURCES_FILE.exists():
        print(f"[Web Adapter] Không tìm thấy file cấu hình: {SOURCES_FILE}")
        return MAX_TESTS_PER_RUN, []

    data = json.loads(SOURCES_FILE.read_text(encoding="utf-8"))
    max_tests = int(data.get("max_tests_per_run", MAX_TESTS_PER_RUN))
    sources = data.get("sources", [])
    return min(max_tests, MAX_TESTS_PER_RUN), sources


def _make_source_id(prefix: str, test_url: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", test_url.rstrip("/").split("/")[-1]).strip("-").lower()
    digest = hashlib.sha1(test_url.encode("utf-8")).hexdigest()[:8]
    if slug:
        return f"{prefix}-{slug[:40]}-{digest}"
    return f"{prefix}-{digest}"


def _clean_html_for_ai(html: str, max_chars: int = 80_000) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "footer", "nav"]):
        tag.decompose()
    cleaned = str(soup.body or soup)
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned[:max_chars]


def parse_html_with_gemini(
    html: str,
    source_id: str,
    fallback_title: str,
    test_type: str = "full_test",
    year: Optional[int] = None,
) -> RawTest:
    """Fallback parser: use Gemini Structured Output to extract RawTest from raw HTML."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "Không thể chạy Gemini HTML fallback vì thiếu biến GEMINI_API_KEY."
        )

    model_name = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    client = genai.Client(api_key=api_key)
    cleaned_html = _clean_html_for_ai(html)

    prompt = f"""Trích xuất toàn bộ đề thi TOEIC từ đoạn HTML sau thành JSON khớp đúng schema RawTest.
Yêu cầu:
- `source_id` bắt buộc giữ nguyên: "{source_id}"
- Nếu không tìm thấy tiêu đề rõ ràng trong HTML, dùng: "{fallback_title}"
- `test_type`: "{test_type}"
- `year`: {year if year is not None else "null"}
- `status`: "published"
- Giữ nguyên URL đầy đủ của audio/ảnh nếu có trong HTML.
- Mỗi nhóm câu hỏi có `part_number` (1..7), `order_index` tăng dần từ 1, và danh sách `questions` có `question_number`, `content`, `options` (A/B/C/D), `correct_answer`.

HTML:
{cleaned_html}
"""

    response = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=RawTest,
            temperature=0.1,
        ),
    )

    if getattr(response, "parsed", None) is not None:
        parsed = response.parsed
        if isinstance(parsed, RawTest):
            return parsed.model_copy(update={"source_id": source_id})
        return RawTest.model_validate(parsed).model_copy(update={"source_id": source_id})

    raw_text = (response.text or "").strip()
    if not raw_text:
        raise ValueError("Gemini HTML fallback trả về rỗng.")
    return RawTest.model_validate_json(raw_text).model_copy(
        update={"source_id": source_id}
    )


def _parse_with_selectors(
    html: str,
    base_url: str,
    source_id: str,
    source_cfg: dict[str, Any],
) -> Optional[RawTest]:
    """Attempt deterministic BeautifulSoup extraction using CSS selectors from sources.json."""
    selectors = source_cfg.get("selectors") or {}
    soup = BeautifulSoup(html, "html.parser")

    title_sel = selectors.get("title", "h1")
    title_el = soup.select_one(title_sel)
    title = title_el.get_text(strip=True) if title_el else source_id

    group_sel = selectors.get("group_container", ".question-group")
    group_nodes = soup.select(group_sel)
    if not group_nodes:
        return None

    groups: list[RawQuestionGroup] = []
    q_counter = 1

    for idx, g_node in enumerate(group_nodes, start=1):
        part_attr = g_node.get("data-part")
        part_number = int(part_attr) if part_attr and str(part_attr).isdigit() else 5
        part_number = max(1, min(7, part_number))

        audio_url: Optional[str] = None
        audio_el = g_node.select_one(selectors.get("audio", "audio source, audio"))
        if audio_el and audio_el.get("src"):
            audio_url = urljoin(base_url, str(audio_el["src"]))

        image_urls: list[str] = []
        for img_el in g_node.select(selectors.get("image", "img")):
            src = img_el.get("src")
            if src:
                image_urls.append(urljoin(base_url, str(src)))

        passage_el = g_node.select_one(selectors.get("passage", ".passage-content"))
        passage_html = str(passage_el) if passage_el else None

        transcript_el = g_node.select_one(
            selectors.get("transcript", ".transcript-content")
        )
        transcript = transcript_el.get_text("\n", strip=True) if transcript_el else None

        questions: list[RawQuestion] = []
        for q_node in g_node.select(selectors.get("question_item", ".question-item")):
            content_el = q_node.select_one(
                selectors.get("question_content", ".question-text")
            )
            content = content_el.get_text(" ", strip=True) if content_el else ""

            options: dict[str, str] = {}
            option_letters = ["A", "B", "C", "D"]
            for opt_idx, opt_el in enumerate(
                q_node.select(selectors.get("option_item", ".option-item"))[:4]
            ):
                options[option_letters[opt_idx]] = opt_el.get_text(" ", strip=True)

            ans_el = q_node.select_one(
                selectors.get("correct_answer", ".correct-answer")
            )
            ans_text = (
                ans_el.get_text(strip=True).upper()[:1] if ans_el else "A"
            )
            if ans_text not in {"A", "B", "C", "D"}:
                ans_text = "A"

            if options:
                questions.append(
                    RawQuestion(
                        question_number=q_counter,
                        content=content,
                        options=options,
                        correct_answer=ans_text,  # type: ignore[arg-type]
                    )
                )
                q_counter += 1

        if questions:
            groups.append(
                RawQuestionGroup(
                    part_number=part_number,
                    order_index=idx,
                    audio_url=audio_url,
                    image_urls=image_urls,
                    passage_html=passage_html,
                    transcript=transcript,
                    questions=questions,
                )
            )

    if not groups:
        return None

    return RawTest(
        source_id=source_id,
        title=title,
        test_type=source_cfg.get("test_type", "full_test"),
        year=source_cfg.get("year"),
        status="published",
        groups=groups,
    )


def fetch_web_tests(existing_source_ids: set[str]) -> list[RawTest]:
    """Scrape new TOEIC tests from enabled sources in `sources.json` using Playwright."""
    max_tests, sources = _load_sources_config()
    enabled_sources = [s for s in sources if s.get("enabled")]

    if not enabled_sources:
        print(
            "[Web Adapter] Chưa có nguồn nào được bật (enabled: true) trong crawler/sources.json."
        )
        return []

    collected_tests: list[RawTest] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/131.0.0.0 Safari/537.36"
            )
        )
        page = context.new_page()

        try:
            for source_cfg in enabled_sources:
                if len(collected_tests) >= max_tests:
                    break

                list_url = source_cfg.get("list_url", "").strip()
                if not list_url:
                    continue

                source_prefix = source_cfg.get("source_prefix", "web")
                link_selector = (source_cfg.get("selectors") or {}).get(
                    "test_link", "a"
                )

                print(f"[Web Adapter] Đang quét danh sách đề từ: {list_url}")
                page.goto(list_url, wait_until="networkidle", timeout=45_000)
                list_soup = BeautifulSoup(page.content(), "html.parser")

                candidate_links: list[tuple[str, str]] = []
                seen_urls: set[str] = set()
                for a_tag in list_soup.select(link_selector):
                    href = a_tag.get("href")
                    if not href:
                        continue
                    full_url = urljoin(list_url, str(href))
                    if full_url in seen_urls:
                        continue
                    seen_urls.add(full_url)
                    candidate_links.append((full_url, a_tag.get_text(" ", strip=True)))

                for test_url, link_title in candidate_links:
                    if len(collected_tests) >= max_tests:
                        break

                    source_id = _make_source_id(source_prefix, test_url)
                    if source_id in existing_source_ids:
                        print(f"[Web Adapter] Bỏ qua đề đã tồn tại: {source_id}")
                        continue

                    print(f"[Web Adapter] Đang tải đề mới: {test_url} ({source_id})")
                    page.goto(test_url, wait_until="networkidle", timeout=45_000)
                    html = page.content()

                    parsed_test = _parse_with_selectors(
                        html=html,
                        base_url=test_url,
                        source_id=source_id,
                        source_cfg=source_cfg,
                    )

                    if parsed_test is None:
                        print(
                            f"[Web Adapter] Selector không khớp cho {source_id}, "
                            "chuyển sang Gemini HTML fallback..."
                        )
                        parsed_test = parse_html_with_gemini(
                            html=html,
                            source_id=source_id,
                            fallback_title=link_title or source_id,
                            test_type=source_cfg.get("test_type", "full_test"),
                            year=source_cfg.get("year"),
                        )

                    collected_tests.append(parsed_test)
                    existing_source_ids.add(source_id)
        finally:
            browser.close()

    return collected_tests

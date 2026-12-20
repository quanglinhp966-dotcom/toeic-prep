from __future__ import annotations

import html as html_lib
import json
import os
import re
import time
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup, NavigableString, Tag
from google import genai
from google.genai import types

from models import RawQuestion, RawQuestionGroup, RawTest

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

PLACEHOLDER_LEGEND_PATTERNS = (
    "nothing is printed for this question",
    "listen, then choose",
)

PLACEHOLDER_OPT_PATTERN = re.compile(r"^option\s+[A-D]$", re.IGNORECASE)


def _clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _is_placeholder_legend(text: str) -> bool:
    lower = text.lower()
    return any(p in lower for p in PLACEHOLDER_LEGEND_PATTERNS)


def _extract_audio_src(node: Tag, base_url: str) -> Optional[str]:
    audio = node.select_one("audio")
    if not audio:
        return None
    src = audio.get("src")
    if not src:
        source = audio.select_one("source[src]")
        src = source.get("src") if source else None
    if isinstance(src, str) and src.strip():
        return urljoin(base_url, src.strip())
    return None


def _extract_shared_audio(soup: BeautifulSoup, base_url: str) -> Optional[str]:
    """Find a Part-level audio element located outside the answer form."""
    form = soup.select_one("form")
    for audio in soup.select("audio"):
        if form and form in audio.parents:
            continue
        src = audio.get("src")
        if not src:
            source = audio.select_one("source[src]")
            src = source.get("src") if source else None
        if isinstance(src, str) and src.strip():
            return urljoin(base_url, src.strip())
    return None


def _extract_script_text(details_el: Tag) -> Optional[str]:
    body = details_el.select_one(".script__body") or details_el
    parts: list[str] = []
    for child in body.descendants:
        if isinstance(child, Tag) and child.name == "br":
            parts.append("\n")
        elif isinstance(child, NavigableString):
            parent = child.parent
            if isinstance(parent, Tag) and parent.name == "summary":
                continue
            parts.append(str(child))
    text = "".join(parts)
    # Normalize blank lines while preserving speaker line breaks
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    cleaned_lines = [ln for ln in lines if ln]
    result = "\n".join(cleaned_lines).strip()
    return result or None


def _format_doc_body_html(doc_body: Tag) -> str:
    """Convert a .doc__body container (plain newlines + optional <b> blanks) into clean HTML."""
    # Preserve inline HTML like <b class="doc__blank">(141)</b>
    raw_inner = "".join(str(child) for child in doc_body.children).strip()
    if not raw_inner:
        return ""
    if "<p>" in raw_inner.lower() or "<table" in raw_inner.lower():
        return raw_inner

    paragraphs = re.split(r"\r?\n\s*\r?\n", raw_inner)
    html_parts: list[str] = []
    for para in paragraphs:
        p = para.strip()
        if not p:
            continue
        p_html = p.replace("\r\n", "<br/>").replace("\n", "<br/>")
        html_parts.append(f"<p>{p_html}</p>")
    return "\n".join(html_parts)


def _extract_doc_set(section: Tag, base_url: str) -> tuple[Optional[str], list[str]]:
    title_el = section.select_one(".doc-set__title")
    html_blocks: list[str] = []
    if title_el:
        title_text = _clean_text(title_el.get_text(" ", strip=True))
        if title_text:
            html_blocks.append(f"<h3>{html_lib.escape(title_text)}</h3>")

    for article in section.select("article.doc"):
        doc_body = article.select_one(".doc__body")
        if doc_body:
            formatted = _format_doc_body_html(doc_body)
            if formatted:
                html_blocks.append(f'<div class="memo">{formatted}</div>')

    images: list[str] = []
    for img in section.select("img[src]"):
        src = img.get("src")
        if isinstance(src, str) and src.strip() and "favicon" not in src.lower():
            images.append(urljoin(base_url, src.strip()))

    passage_html = "\n".join(html_blocks).strip() or None
    return passage_html, images


def _parse_qgroup(
    qgroup: Tag,
    part_number: int,
    fallback_qnum: int,
) -> tuple[Optional[RawQuestion], Optional[str]]:
    """Parse a graded `fieldset.qgroup` into (RawQuestion, optional_transcript_piece)."""
    legend = qgroup.select_one("legend.qgroup__legend")
    q_num = fallback_qnum
    legend_text = ""

    if legend:
        num_el = legend.select_one(".qgroup__num")
        if num_el:
            num_raw = _clean_text(num_el.get_text())
            if num_raw.isdigit():
                q_num = int(num_raw)
        # Clone text excluding .qgroup__num
        legend_pieces: list[str] = []
        for child in legend.children:
            if isinstance(child, Tag) and "qgroup__num" in (child.get("class") or []):
                continue
            if isinstance(child, Tag):
                legend_pieces.append(child.get_text(" ", strip=True))
            elif isinstance(child, NavigableString):
                legend_pieces.append(str(child))
        legend_text = _clean_text(" ".join(legend_pieces))

    labels = qgroup.select("label.opt")
    if not labels:
        return None, None

    raw_options: dict[str, str] = {}
    correct_answer: Optional[str] = None
    has_spoken_text = False

    for label in labels:
        key_el = label.select_one(".opt__key")
        inp_el = label.select_one("input[value]")
        opt_key = ""
        if key_el:
            opt_key = _clean_text(key_el.get_text()).upper()[:1]
        elif inp_el:
            opt_key = str(inp_el.get("value") or "").strip().upper()[:1]
        if opt_key not in {"A", "B", "C", "D"}:
            continue

        text_el = label.select_one(".opt__text")
        opt_text = _clean_text(text_el.get_text(" ", strip=True)) if text_el else ""
        if opt_text and not PLACEHOLDER_OPT_PATTERN.match(opt_text):
            has_spoken_text = True
        raw_options[opt_key] = opt_text

        classes = label.get("class") or []
        if "is-correct" in classes:
            correct_answer = opt_key

    if not raw_options:
        return None, None

    if correct_answer not in raw_options:
        # Cannot reliably store a question with no detected correct answer
        return None, None

    transcript_piece: Optional[str] = None

    if part_number == 1:
        content = (
            "Look at the photograph and choose the statement that best describes what you see."
        )
        display_options = {k: f"({k})" for k in sorted(raw_options.keys())}
        if has_spoken_text:
            transcript_piece = "\n".join(
                f"({k}) {raw_options[k]}" for k in sorted(raw_options.keys())
            )
    elif part_number == 2:
        content = "Listen and choose the best response."
        display_options = {k: f"({k})" for k in sorted(raw_options.keys())}
        lines = []
        if legend_text and not _is_placeholder_legend(legend_text):
            lines.append(f"Question: {legend_text}")
        if has_spoken_text:
            lines.extend(
                f"({k}) {raw_options[k]}" for k in sorted(raw_options.keys())
            )
        transcript_piece = "\n".join(lines) if lines else None
    else:
        if not legend_text or _is_placeholder_legend(legend_text):
            content = (
                f"Choose the best answer for blank ({q_num})."
                if part_number == 6
                else f"Question {q_num}"
            )
        else:
            content = legend_text
        display_options = {k: raw_options[k] for k in sorted(raw_options.keys())}

    question = RawQuestion(
        question_number=max(1, min(200, q_num)),
        content=content,
        options=display_options,
        correct_answer=correct_answer,  # type: ignore[arg-type]
    )
    return question, transcript_piece


def _parse_part_html(
    html: str,
    part_number: int,
    base_url: str,
    next_qnum: int,
) -> tuple[list[RawQuestionGroup], int]:
    soup = BeautifulSoup(html, "html.parser")
    form = soup.select_one("form")
    if not form:
        return [], next_qnum

    shared_audio = _extract_shared_audio(soup, base_url)
    groups: list[RawQuestionGroup] = []

    if part_number == 1:
        photo_blocks = form.select("div.photo-q")
        for block in photo_blocks:
            qgroup = block.select_one("fieldset.qgroup")
            if not qgroup:
                continue
            q, transcript = _parse_qgroup(qgroup, 1, next_qnum)
            if not q:
                continue
            next_qnum = max(next_qnum + 1, q.question_number + 1)

            images: list[str] = []
            for img in block.select("img[src]"):
                src = img.get("src")
                if isinstance(src, str) and src.strip() and "favicon" not in src.lower():
                    images.append(urljoin(base_url, src.strip()))

            item_audio = _extract_audio_src(block, base_url) or shared_audio
            groups.append(
                RawQuestionGroup(
                    part_number=1,
                    order_index=0,
                    audio_url=item_audio,
                    image_urls=images,
                    transcript=transcript,
                    questions=[q],
                )
            )
        return groups, next_qnum

    if part_number == 2:
        for qgroup in form.select("fieldset.qgroup"):
            q, transcript = _parse_qgroup(qgroup, 2, next_qnum)
            if not q:
                continue
            next_qnum = max(next_qnum + 1, q.question_number + 1)
            item_audio = _extract_audio_src(qgroup, base_url) or shared_audio
            groups.append(
                RawQuestionGroup(
                    part_number=2,
                    order_index=0,
                    audio_url=item_audio,
                    transcript=transcript,
                    questions=[q],
                )
            )
        return groups, next_qnum

    if part_number in (3, 4):
        has_clips = form.select_one("div.clip") is not None
        if has_clips:
            cur_audio: Optional[str] = shared_audio
            cur_questions: list[RawQuestion] = []
            cur_transcript: Optional[str] = None

            def flush_clip() -> None:
                if cur_questions:
                    groups.append(
                        RawQuestionGroup(
                            part_number=part_number,
                            order_index=0,
                            audio_url=cur_audio,
                            transcript=cur_transcript,
                            questions=list(cur_questions),
                        )
                    )

            for child in form.find_all(recursive=False):
                if not isinstance(child, Tag):
                    continue
                classes = child.get("class") or []
                if child.name == "div" and "clip" in classes:
                    flush_clip()
                    cur_audio = _extract_audio_src(child, base_url) or shared_audio
                    cur_questions = []
                    cur_transcript = None
                elif child.name == "fieldset" and "qgroup" in classes:
                    q, _ = _parse_qgroup(child, part_number, next_qnum)
                    if q:
                        cur_questions.append(q)
                        next_qnum = max(next_qnum + 1, q.question_number + 1)
                elif child.name == "details" and "script" in classes:
                    cur_transcript = _extract_script_text(child)

            flush_clip()
        else:
            # Shared Part audio without per-clip markers: chunk consecutive 3 questions
            flat_questions: list[RawQuestion] = []
            for qgroup in form.select("fieldset.qgroup"):
                q, _ = _parse_qgroup(qgroup, part_number, next_qnum)
                if q:
                    flat_questions.append(q)
                    next_qnum = max(next_qnum + 1, q.question_number + 1)

            for i in range(0, len(flat_questions), 3):
                chunk = flat_questions[i : i + 3]
                if chunk:
                    groups.append(
                        RawQuestionGroup(
                            part_number=part_number,
                            order_index=0,
                            audio_url=shared_audio,
                            transcript=None,
                            questions=chunk,
                        )
                    )
        return groups, next_qnum

    if part_number == 5:
        for qgroup in form.select("fieldset.qgroup"):
            q, _ = _parse_qgroup(qgroup, 5, next_qnum)
            if not q:
                continue
            next_qnum = max(next_qnum + 1, q.question_number + 1)
            groups.append(
                RawQuestionGroup(
                    part_number=5,
                    order_index=0,
                    questions=[q],
                )
            )
        return groups, next_qnum

    # Part 6 & 7: section.doc-set followed by fieldset.qgroup items
    cur_passage_html: Optional[str] = None
    cur_images: list[str] = []
    cur_questions: list[RawQuestion] = []

    def flush_doc() -> None:
        if cur_questions:
            groups.append(
                RawQuestionGroup(
                    part_number=part_number,
                    order_index=0,
                    image_urls=list(cur_images),
                    passage_html=cur_passage_html,
                    questions=list(cur_questions),
                )
            )

    for child in form.find_all(recursive=False):
        if not isinstance(child, Tag):
            continue
        classes = child.get("class") or []
        if child.name == "section" and "doc-set" in classes:
            flush_doc()
            cur_passage_html, cur_images = _extract_doc_set(child, base_url)
            cur_questions = []
        elif child.name == "fieldset" and "qgroup" in classes:
            q, _ = _parse_qgroup(child, part_number, next_qnum)
            if q:
                cur_questions.append(q)
                next_qnum = max(next_qnum + 1, q.question_number + 1)

    flush_doc()
    return groups, next_qnum


def discover_test_urls(client: httpx.Client, index_url: str) -> list[tuple[str, str]]:
    """Discover unique TOEIC test URLs from the configured index page.

    Returns list of (slug, absolute_url) sorted with numbered practice tests first.
    """
    resp = client.get(index_url)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")

    resolved_index = str(resp.url)
    parsed_index = urlparse(resolved_index)
    base_path = parsed_index.path.rstrip("/") + "/"

    discovered: dict[str, str] = {}
    for a_tag in soup.select("a[href]"):
        href = a_tag.get("href")
        if not isinstance(href, str) or not href.strip():
            continue
        full_url = urljoin(resolved_index, href.strip())
        parsed = urlparse(full_url)
        if parsed.netloc and parsed.netloc != parsed_index.netloc:
            continue
        path = parsed.path
        if not path.startswith(base_path):
            continue
        rel = path[len(base_path) :].strip("/")
        if not rel or "/" in rel:
            continue
        # Skip single-part guide/overview pages like part-1-photographs
        if re.match(r"^part-\d+", rel, re.IGNORECASE):
            continue
        clean_url = f"{parsed.scheme}://{parsed.netloc}{base_path}{rel}/"
        if rel not in discovered:
            discovered[rel] = clean_url

    def sort_key(item: tuple[str, str]) -> tuple[int, int, str]:
        slug = item[0].lower()
        m = re.match(r"^practice-test-(\d+)$", slug)
        if m:
            return (0, int(m.group(1)), slug)
        if "sample" in slug:
            return (2, 0, slug)
        return (1, 0, slug)

    return sorted(discovered.items(), key=sort_key)


def scrape_test(client: httpx.Client, test_url: str, source_id: str) -> RawTest:
    """Fetch metadata and POST every available Part to scrape the complete test."""
    meta_resp = client.get(test_url)
    meta_resp.raise_for_status()
    canonical_test_url = str(meta_resp.url).split("?")[0].rstrip("/") + "/"
    soup = BeautifulSoup(meta_resp.text, "html.parser")

    h1 = soup.select_one("h1")
    title = _clean_text(h1.get_text(" ", strip=True)) if h1 else source_id

    part_numbers: list[int] = list(range(1, 8))
    meta_el = soup.select_one("#tt-test-meta")
    if meta_el and meta_el.string:
        try:
            meta_json = json.loads(meta_el.string)
            parts = meta_json.get("parts") or []
            parsed_nums = sorted(
                {
                    int(p["n"])
                    for p in parts
                    if isinstance(p, dict) and str(p.get("n", "")).isdigit()
                }
            )
            if parsed_nums:
                part_numbers = [n for n in parsed_nums if 1 <= n <= 7]
        except Exception:
            pass

    all_groups: list[RawQuestionGroup] = []
    next_qnum = 1

    for part_num in part_numbers:
        part_url = f"{canonical_test_url}?part={part_num}"
        print(f"[Web Adapter] Đang tải Part {part_num}: {source_id}...")
        part_resp = client.post(part_url, data={})
        part_resp.raise_for_status()

        part_groups, next_qnum = _parse_part_html(
            html=part_resp.text,
            part_number=part_num,
            base_url=part_url,
            next_qnum=next_qnum,
        )
        print(
            f"[Web Adapter]   -> Part {part_num}: {len(part_groups)} nhóm, "
            f"{sum(len(g.questions) for g in part_groups)} câu"
        )
        all_groups.extend(part_groups)
        time.sleep(0.4)

    if not all_groups:
        raise RuntimeError(f"Không trích xuất được câu hỏi nào từ đề {source_id}.")

    # Re-index deterministically across the test
    indexed_groups = [
        g.model_copy(update={"order_index": idx})
        for idx, g in enumerate(all_groups, start=1)
    ]

    total_questions = sum(len(g.questions) for g in indexed_groups)
    test_type = "LR" if total_questions >= 100 else "mini_test"

    return RawTest(
        source_id=source_id,
        title=title,
        test_type=test_type,
        year=None,
        status="published",
        groups=indexed_groups,
    )


def fetch_web_tests(
    existing_source_ids: set[str], limit: int = 1
) -> list[RawTest]:
    """Discover and scrape up to `limit` new TOEIC tests from CRAWLER_SOURCE_URL."""
    source_url = os.getenv("CRAWLER_SOURCE_URL", "").strip()
    if not source_url:
        print(
            "[Web Adapter] Chưa cấu hình CRAWLER_SOURCE_URL trong môi trường/crawler/.env."
        )
        return []

    max_limit = max(1, limit)
    collected: list[RawTest] = []

    with httpx.Client(
        follow_redirects=True, timeout=45.0, headers=DEFAULT_HEADERS
    ) as client:
        candidates = discover_test_urls(client, source_url)
        print(f"[Web Adapter] Tìm thấy {len(candidates)} bộ đề trên nguồn.")

        for slug, test_url in candidates:
            if len(collected) >= max_limit:
                break

            source_id = f"web-{slug}"
            if source_id in existing_source_ids:
                print(f"[Web Adapter] Bỏ qua đề đã tồn tại: {source_id}")
                continue

            print(f"[Web Adapter] Bắt đầu thu thập đề mới: {source_id}")
            raw_test = scrape_test(client, test_url, source_id)
            collected.append(raw_test)
            existing_source_ids.add(source_id)

    return collected


def parse_html_with_gemini(
    html: str,
    source_id: str,
    fallback_title: str,
    test_type: str = "LR",
    year: Optional[int] = None,
) -> RawTest:
    """Optional fallback parser using Gemini Structured Output on raw HTML."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "Không thể chạy Gemini HTML fallback vì thiếu biến GEMINI_API_KEY."
        )

    model_name = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )
    client = genai.Client(api_key=api_key)
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "footer", "nav"]):
        tag.decompose()
    cleaned_html = re.sub(r"\s{2,}", " ", str(soup.body or soup))[:80_000]

    prompt = (
        f'Trích xuất đề thi TOEIC từ HTML sau thành JSON khớp RawTest. '
        f'source_id="{source_id}", title mặc định="{fallback_title}", '
        f'test_type="{test_type}", year={year if year is not None else "null"}.\n\nHTML:\n{cleaned_html}'
    )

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
        return RawTest.model_validate(parsed).model_copy(
            update={"source_id": source_id}
        )
    return RawTest.model_validate_json((response.text or "").strip()).model_copy(
        update={"source_id": source_id}
    )

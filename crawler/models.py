from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


ALLOWED_TAGS: list[str] = [
    # Part 1
    "part1_action",
    "part1_state",
    "part1_location",
    # Part 2
    "part2_wh_question",
    "part2_yes_no",
    "part2_indirect",
    "part2_statement",
    # Part 3
    "part3_main_idea",
    "part3_detail",
    "part3_inference",
    "part3_graphic",
    # Part 4
    "part4_main_idea",
    "part4_detail",
    "part4_inference",
    "part4_graphic",
    # Part 5
    "part5_word_form",
    "part5_vocabulary",
    "part5_preposition",
    "part5_tense",
    "part5_conjunction",
    "part5_pronoun",
    "part5_relative_clause",
    # Part 6
    "part6_vocabulary",
    "part6_grammar",
    "part6_sentence_insert",
    # Part 7
    "part7_main_idea",
    "part7_detail",
    "part7_inference",
    "part7_paraphrase",
    "part7_not_true",
    "part7_vocabulary_in_context",
    "part7_sentence_insert",
]


class RawQuestion(BaseModel):
    question_number: int = Field(..., ge=1, le=200)
    content: str = Field(default="")
    options: dict[str, str] = Field(
        ...,
        description='Mapping of option letters to text, e.g. {"A": "...", "B": "...", "C": "...", "D": "..."}',
    )
    correct_answer: Literal["A", "B", "C", "D"]
    explanation_vi: Optional[str] = None
    tags: list[str] = Field(default_factory=list)

    @field_validator("options")
    @classmethod
    def validate_options(cls, value: dict[str, str]) -> dict[str, str]:
        if not value:
            raise ValueError("options must not be empty")
        valid_keys = {"A", "B", "C", "D"}
        normalized: dict[str, str] = {}
        for k, v in value.items():
            key = k.strip().upper()
            if key not in valid_keys:
                raise ValueError(f"Invalid option key: {k}. Expected A, B, C, or D.")
            normalized[key] = v
        return normalized


class RawQuestionGroup(BaseModel):
    part_number: int = Field(..., ge=1, le=7)
    order_index: int = Field(..., ge=0)
    audio_url: Optional[str] = None
    image_urls: list[str] = Field(default_factory=list)
    passage_html: Optional[str] = None
    transcript: Optional[str] = None
    translation_vi: Optional[str] = None
    questions: list[RawQuestion] = Field(..., min_length=1)


class RawTest(BaseModel):
    source_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    test_type: str = Field(default="full_test", min_length=1)
    year: Optional[int] = Field(default=None, ge=2000, le=2100)
    status: str = Field(default="published", min_length=1)
    groups: list[RawQuestionGroup] = Field(..., min_length=1)


# --- Gemini Enricher Structured Output Schemas ---


class EnrichedQuestion(BaseModel):
    question_number: int = Field(
        ..., description="Số thứ tự câu hỏi tương ứng với input."
    )
    explanation_vi: str = Field(
        ...,
        description="Giải thích ngắn gọn, rõ ràng kiểu gia sư TOEIC: chỉ ra từ khóa/ngữ pháp quyết định đáp án đúng và giải thích bẫy ở các phương án nhiễu.",
    )
    tags: list[str] = Field(
        ...,
        min_length=1,
        max_length=2,
        description="1 đến 2 tag chuẩn chọn từ danh sách cố định.",
    )


class EnrichedGroup(BaseModel):
    group_index: int = Field(
        ..., description="Chỉ số group_index tương ứng trong batch đầu vào."
    )
    translation_vi: Optional[str] = Field(
        default=None,
        description="Bản dịch tiếng Việt mượt mà, tự nhiên của transcript hoặc passage_html (để null nếu không có cả hai).",
    )
    questions: list[EnrichedQuestion] = Field(
        ..., description="Danh sách giải thích và tag cho từng câu hỏi trong nhóm."
    )


class BatchEnrichmentResponse(BaseModel):
    groups: list[EnrichedGroup]

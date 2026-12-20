export type SwSkill = "writing" | "speaking";

export type WritingTaskType = "w_sentence" | "w_email" | "w_essay";
export type SpeakingTaskType = "s_read_aloud" | "s_respond_info" | "s_opinion";
export type SwTaskType = WritingTaskType | SpeakingTaskType;

export interface SwTaskDefinition<T extends string = string> {
  id: T;
  code: string;
  label: string;
  description: string;
  timeHint: string;
  suggestedSeconds: number;
  wordHint?: string;
}

export const WRITING_TASKS: readonly SwTaskDefinition<WritingTaskType>[] = [
  {
    id: "w_sentence",
    code: "Questions 1–5",
    label: "Viết câu mô tả tranh",
    description: "Viết 1 câu hoàn chỉnh mô tả tình huống, bắt buộc dùng 2 từ khóa cho sẵn.",
    timeHint: "2 phút",
    suggestedSeconds: 120,
    wordHint: "10–25 từ",
  },
  {
    id: "w_email",
    code: "Questions 6–7",
    label: "Trả lời Email công sở",
    description: "Đọc email công việc và viết phản hồi đáp ứng đủ 3 yêu cầu cụ thể.",
    timeHint: "10 phút",
    suggestedSeconds: 600,
    wordHint: "100–160 từ",
  },
  {
    id: "w_essay",
    code: "Question 8",
    label: "Bài luận nêu quan điểm",
    description: "Viết bài luận nghị luận công sở/đời sống có luận điểm và ví dụ rõ ràng.",
    timeHint: "30 phút",
    suggestedSeconds: 1800,
    wordHint: "250–300 từ",
  },
];

export const SPEAKING_TASKS: readonly SwTaskDefinition<SpeakingTaskType>[] = [
  {
    id: "s_read_aloud",
    code: "Questions 1–2",
    label: "Đọc to đoạn văn (Read Aloud)",
    description: "Đọc rõ ràng, đúng trọng âm và ngắt nghỉ tự nhiên đoạn thông báo/quảng cáo.",
    timeHint: "45 giây",
    suggestedSeconds: 45,
  },
  {
    id: "s_respond_info",
    code: "Questions 5–7",
    label: "Trả lời câu hỏi tình huống",
    description: "Nghe/đọc câu hỏi phỏng vấn ngắn và trả lời trực diện, tự nhiên.",
    timeHint: "30 giây",
    suggestedSeconds: 30,
  },
  {
    id: "s_opinion",
    code: "Question 11",
    label: "Nêu quan điểm (Express Opinion)",
    description: "Trình bày quan điểm kèm lý do và ví dụ cụ thể trong 60 giây.",
    timeHint: "60 giây",
    suggestedSeconds: 60,
  },
];

export interface GeneratedSwPrompt {
  title: string;
  instructions: string;
  prompt_text: string;
  keywords?: string[];
  requirements?: string[];
  suggested_seconds?: number;
}

export interface CriterionScore {
  score: number;
  max_score: number;
  comment_vi: string;
}

export interface WritingCorrection {
  original: string;
  fixed: string;
  reason_vi: string;
}

export interface WritingGradeResult {
  estimated_score: number;
  band_label: string;
  criteria: {
    grammar: CriterionScore;
    vocabulary: CriterionScore;
    coherence: CriterionScore;
    task_completion: CriterionScore;
  };
  corrections: WritingCorrection[];
  upgraded_sample: string;
}

export interface SpeakingGradeResult {
  transcript: string;
  estimated_score: number;
  band_label: string;
  criteria: {
    pronunciation: CriterionScore;
    intonation_fluency: CriterionScore;
    grammar_vocab: CriterionScore;
    relevance: CriterionScore;
  };
  tips_vi: string[];
  model_answer: string;
}

export const MAX_SPEAKING_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_SPEAKING_RECORD_SECONDS = 75;

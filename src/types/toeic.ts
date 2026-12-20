export type ExamMode = "full_test" | "practice";

export interface ToeicQuestion {
  id: string;
  group_id: string;
  question_number: number;
  content: string | null;
  options: Record<string, string>;
  correct_answer: string;
  explanation_vi: string | null;
  tags: string[];
}

export interface ToeicQuestionGroup {
  id: string;
  test_id: string;
  part_number: number;
  order_index: number;
  audio_url: string | null;
  image_urls: string[];
  passage_html: string | null;
  transcript: string | null;
  translation_vi: string | null;
  questions: ToeicQuestion[];
}

export interface ToeicTestDetail {
  id: string;
  source_id: string | null;
  title: string;
  test_type: string | null;
  year: number | null;
  status: string | null;
  created_at: string;
}

export interface TestLibraryItem {
  id: string;
  title: string;
  test_type: string | null;
  year: number | null;
  created_at: string;
  question_count: number;
  parts: number[];
}

export interface RecentAttemptItem {
  id: string;
  test_id: string;
  test_title: string;
  mode: ExamMode | string;
  selected_parts: number[];
  listening_score: number;
  reading_score: number;
  total_score: number;
  duration_seconds: number | null;
  completed_at: string;
}

export interface UserAttemptDetail {
  id: string;
  user_id: string;
  test_id: string;
  mode: ExamMode | string;
  selected_parts: number[];
  user_answers: Record<string, string>;
  listening_score: number;
  reading_score: number;
  total_score: number;
  duration_seconds: number | null;
  completed_at: string;
}

export interface PartScoreStat {
  partNumber: number;
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
  accuracyPercent: number;
}

export interface ScoreBreakdown {
  listeningCorrect: number;
  listeningTotal: number;
  readingCorrect: number;
  readingTotal: number;
  listeningScore: number;
  readingScore: number;
  totalScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  isEstimated: boolean;
  partStats: PartScoreStat[];
}

export const PART_LABELS: Record<number, string> = {
  1: "Part 1 - Mô tả tranh",
  2: "Part 2 - Hỏi đáp",
  3: "Part 3 - Hội thoại ngắn",
  4: "Part 4 - Bài nói ngắn",
  5: "Part 5 - Hoàn thành câu",
  6: "Part 6 - Hoàn thành đoạn văn",
  7: "Part 7 - Đọc hiểu",
};

export const PART_SHORT_LABELS: Record<number, string> = {
  1: "Part 1",
  2: "Part 2",
  3: "Part 3",
  4: "Part 4",
  5: "Part 5",
  6: "Part 6",
  7: "Part 7",
};

export function getUserAnswer(
  userAnswers: Record<string, string> | null | undefined,
  question: Pick<ToeicQuestion, "id" | "question_number">
): string | undefined {
  if (!userAnswers) return undefined;
  const byId = userAnswers[question.id];
  if (typeof byId === "string" && byId.trim() !== "") {
    return byId.trim().toUpperCase();
  }
  const byNum = userAnswers[String(question.question_number)];
  if (typeof byNum === "string" && byNum.trim() !== "") {
    return byNum.trim().toUpperCase();
  }
  return undefined;
}

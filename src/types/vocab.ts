export type SrsRating = "again" | "good" | "easy";

export interface SavedVocabItem {
  id: string;
  user_id: string;
  word: string;
  phonetic: string | null;
  meaning_vi: string;
  context_sentence: string | null;
  interval_days: number;
  next_review_at: string;
}

export interface TutorQuestionContext {
  questionId: string;
  questionNumber: number;
  partNumber: number;
  passageHtml?: string | null;
  transcript?: string | null;
  content?: string | null;
  options: Record<string, string>;
  userAnswer?: string | null;
  correctAnswer: string;
  explanationVi?: string | null;
}

export interface TutorChatMessage {
  role: "user" | "assistant";
  content: string;
}

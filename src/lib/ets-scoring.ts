import {
  getUserAnswer,
  type ExamMode,
  type PartScoreStat,
  type ScoreBreakdown,
  type ToeicQuestionGroup,
} from "@/types/toeic";

/**
 * Standard ETS TOEIC Listening raw-to-scaled conversion table (0..100 -> 5..495).
 */
export const LISTENING_SCORE_TABLE: readonly number[] = [
  5, 5, 5, 5, 5, 5, 5, 5, 5, 5, // 0..9
  5, 5, 5, 5, 5, 5, 5, 5, 10, 15, // 10..19
  20, 25, 30, 35, 40, 45, 50, 55, 60, 65, // 20..29
  70, 75, 80, 85, 90, 95, 100, 110, 115, 120, // 30..39
  125, 130, 135, 145, 150, 155, 165, 170, 175, 185, // 40..49
  190, 195, 200, 210, 215, 220, 225, 230, 240, 245, // 50..59
  250, 260, 265, 270, 280, 285, 290, 300, 305, 310, // 60..69
  320, 325, 330, 340, 345, 350, 360, 365, 370, 380, // 70..79
  385, 390, 395, 405, 410, 420, 425, 430, 440, 445, // 80..89
  455, 460, 470, 475, 480, 485, 495, 495, 495, 495, // 90..99
  495, // 100
];

/**
 * Standard ETS TOEIC Reading raw-to-scaled conversion table (0..100 -> 5..495).
 */
export const READING_SCORE_TABLE: readonly number[] = [
  5, 5, 5, 5, 5, 5, 5, 5, 5, 5, // 0..9
  5, 5, 5, 5, 5, 5, 5, 5, 5, 5, // 10..19
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, // 20..29
  55, 60, 65, 70, 75, 80, 85, 90, 95, 105, // 30..39
  110, 115, 120, 125, 130, 140, 145, 150, 155, 165, // 40..49
  170, 175, 180, 190, 195, 200, 205, 215, 220, 225, // 50..59
  235, 240, 245, 255, 260, 265, 275, 280, 285, 295, // 60..69
  300, 305, 315, 320, 330, 335, 340, 350, 355, 360, // 70..79
  370, 375, 380, 390, 395, 400, 410, 415, 420, 430, // 80..89
  435, 440, 450, 455, 465, 470, 480, 485, 490, 495, // 90..99
  495, // 100
];

function clampIndex(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function convertRawToEtsScore(
  correct: number,
  total: number,
  section: "listening" | "reading",
  isFullStandardTest: boolean
): number {
  if (total <= 0) return 0;
  const table =
    section === "listening" ? LISTENING_SCORE_TABLE : READING_SCORE_TABLE;

  const rawIndex = isFullStandardTest
    ? clampIndex(correct)
    : clampIndex((correct / total) * 100);

  return table[rawIndex] ?? 5;
}

export function calculateToeicScore(
  groups: ToeicQuestionGroup[],
  userAnswers: Record<string, string> | null | undefined,
  mode: ExamMode | string
): ScoreBreakdown {
  let listeningCorrect = 0;
  let listeningTotal = 0;
  let readingCorrect = 0;
  let readingTotal = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const partMap = new Map<
    number,
    { correct: number; wrong: number; unanswered: number; total: number }
  >();

  for (const group of groups) {
    const partNumber = group.part_number;
    const isListening = partNumber >= 1 && partNumber <= 4;

    let partEntry = partMap.get(partNumber);
    if (!partEntry) {
      partEntry = { correct: 0, wrong: 0, unanswered: 0, total: 0 };
      partMap.set(partNumber, partEntry);
    }

    for (const q of group.questions) {
      const selected = getUserAnswer(userAnswers, q);
      const expected = (q.correct_answer || "").trim().toUpperCase();

      partEntry.total += 1;
      if (isListening) {
        listeningTotal += 1;
      } else {
        readingTotal += 1;
      }

      if (!selected) {
        unansweredCount += 1;
        partEntry.unanswered += 1;
      } else if (selected === expected) {
        correctCount += 1;
        partEntry.correct += 1;
        if (isListening) {
          listeningCorrect += 1;
        } else {
          readingCorrect += 1;
        }
      } else {
        wrongCount += 1;
        partEntry.wrong += 1;
      }
    }
  }

  const totalQuestions = listeningTotal + readingTotal;
  const isFullStandardTest =
    mode === "full_test" &&
    totalQuestions === 200 &&
    listeningTotal === 100 &&
    readingTotal === 100;

  const listeningScore = convertRawToEtsScore(
    listeningCorrect,
    listeningTotal,
    "listening",
    isFullStandardTest
  );
  const readingScore = convertRawToEtsScore(
    readingCorrect,
    readingTotal,
    "reading",
    isFullStandardTest
  );
  const totalScore = listeningScore + readingScore;

  const partStats: PartScoreStat[] = Array.from(partMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([partNumber, stat]) => ({
      partNumber,
      correct: stat.correct,
      wrong: stat.wrong,
      unanswered: stat.unanswered,
      total: stat.total,
      accuracyPercent:
        stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
    }));

  return {
    listeningCorrect,
    listeningTotal,
    readingCorrect,
    readingTotal,
    listeningScore,
    readingScore,
    totalScore,
    correctCount,
    wrongCount,
    unansweredCount,
    totalQuestions,
    isEstimated: !isFullStandardTest,
    partStats,
  };
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "00:00";
  }
  const totalSecs = Math.floor(seconds);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatTestTypeLabel(testType: string | null | undefined): string {
  if (!testType) return "TOEIC";
  const normalized = testType.trim().toLowerCase();
  if (normalized === "lr") return "LR";
  if (normalized === "sw") return "SW";
  if (normalized === "full_test") return "Full Test";
  if (normalized === "mini_test") return "Mini Test";
  return testType.toUpperCase();
}

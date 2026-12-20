export const TAG_LABELS_VI: Record<string, string> = {
  // Part 1
  part1_action: "Part 1: Hành động",
  part1_state: "Part 1: Trạng thái",
  part1_location: "Part 1: Vị trí",
  // Part 2
  part2_wh_question: "Part 2: Câu hỏi Wh-",
  part2_yes_no: "Part 2: Câu hỏi Yes/No",
  part2_indirect: "Part 2: Trả lời gián tiếp",
  part2_statement: "Part 2: Câu trần thuật",
  // Part 3
  part3_main_idea: "Part 3: Ý chính",
  part3_detail: "Part 3: Chi tiết",
  part3_inference: "Part 3: Suy luận",
  part3_graphic: "Part 3: Biểu đồ / Hình ảnh",
  // Part 4
  part4_main_idea: "Part 4: Ý chính",
  part4_detail: "Part 4: Chi tiết",
  part4_inference: "Part 4: Suy luận",
  part4_graphic: "Part 4: Biểu đồ / Hình ảnh",
  // Part 5
  part5_word_form: "Part 5: Từ loại",
  part5_vocabulary: "Part 5: Từ vựng",
  part5_preposition: "Part 5: Giới từ",
  part5_tense: "Part 5: Thì động từ",
  part5_conjunction: "Part 5: Liên từ",
  part5_pronoun: "Part 5: Đại từ",
  part5_relative_clause: "Part 5: Mệnh đề quan hệ",
  // Part 6
  part6_vocabulary: "Part 6: Từ vựng",
  part6_grammar: "Part 6: Ngữ pháp",
  part6_sentence_insert: "Part 6: Chèn câu",
  // Part 7
  part7_main_idea: "Part 7: Ý chính",
  part7_detail: "Part 7: Chi tiết",
  part7_inference: "Part 7: Suy luận",
  part7_paraphrase: "Part 7: Diễn đạt lại",
  part7_not_true: "Part 7: Câu KHÔNG đúng",
  part7_vocabulary_in_context: "Part 7: Từ vựng trong ngữ cảnh",
  part7_sentence_insert: "Part 7: Chèn câu",
};

export function getTagLabelVi(tag: string): string {
  const normalized = tag.trim().toLowerCase();
  if (TAG_LABELS_VI[normalized]) {
    return TAG_LABELS_VI[normalized];
  }
  const partMatch = normalized.match(/^part(\d)_(.+)$/);
  if (partMatch) {
    const rest = partMatch[2].replace(/_/g, " ");
    return `Part ${partMatch[1]}: ${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
  }
  return tag.replace(/_/g, " ");
}

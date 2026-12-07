export type QuestionType =
  | "calculation"
  | "word_problem"
  | "short_answer"
  | "fill_blank"
  | "single_choice"
  | "multiple_choice"
  | "true_false"
  | "proof"
  | "drawing"
  | "composite"
  | "general";

export const QUESTION_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: "calculation", label: "计算题" },
  { value: "word_problem", label: "应用题" },
  { value: "short_answer", label: "问答题" },
  { value: "fill_blank", label: "填空题" },
  { value: "single_choice", label: "单选题" },
  { value: "multiple_choice", label: "多选题" },
  { value: "true_false", label: "判断题" },
  { value: "proof", label: "证明题" },
  { value: "drawing", label: "作图题" },
  { value: "composite", label: "复合题" },
  { value: "general", label: "未分类" }
];

export type CalculationLayout = "horizontal" | "vertical" | "stepwise";

export const CALCULATION_LAYOUTS: Array<{
  value: CalculationLayout;
  label: string;
}> = [
  { value: "horizontal", label: "横式" },
  { value: "vertical", label: "竖式" },
  { value: "stepwise", label: "脱式" }
];

export type QuestionGroupType =
  | "calculation_set"
  | "reading_set"
  | "general";

export const QUESTION_GROUP_TYPE_LABELS: Record<QuestionGroupType, string> = {
  calculation_set: "计算题组",
  reading_set: "阅读题组",
  general: "普通题组"
};

export interface GroupedQuestionRecord {
  groupId?: number | null;
  groupPosition?: number | null;
  groupTitle?: string | null;
  groupType?: QuestionGroupType | null;
}

export interface QuestionGroupBucket<T extends GroupedQuestionRecord> {
  groupId: number;
  title: string;
  groupType: QuestionGroupType;
  questions: T[];
}

export function questionTypeLabel(type: QuestionType | null | undefined): string {
  return QUESTION_TYPES.find((item) => item.value === type)?.label || "未分类";
}

export function calculationLayoutLabel(
  layout: CalculationLayout | null | undefined
): string {
  return (
    CALCULATION_LAYOUTS.find((item) => item.value === layout)?.label || ""
  );
}

export function isChoiceQuestion(type: QuestionType | null | undefined): boolean {
  return type === "single_choice" || type === "multiple_choice";
}

export function supportsCalculationLayout(
  type: QuestionType | null | undefined
): boolean {
  return type === "calculation";
}

export function normalizedCalculationLayout(
  type: QuestionType,
  layout: CalculationLayout | null | undefined
): CalculationLayout | null {
  return supportsCalculationLayout(type) ? layout ?? null : null;
}

export function groupQuestionRecords<T extends GroupedQuestionRecord>(
  records: T[]
): QuestionGroupBucket<T>[] {
  const groups = new Map<number, QuestionGroupBucket<T>>();
  for (const record of records) {
    if (!record.groupId) continue;
    const existing = groups.get(record.groupId);
    if (existing) {
      existing.questions.push(record);
      continue;
    }
    groups.set(record.groupId, {
      groupId: record.groupId,
      title: record.groupTitle?.trim() || `题组 ${record.groupId}`,
      groupType: record.groupType || "general",
      questions: [record]
    });
  }
  return [...groups.values()].map((group) => ({
    ...group,
    questions: group.questions.sort(
      (left, right) =>
        (left.groupPosition ?? Number.MAX_SAFE_INTEGER) -
        (right.groupPosition ?? Number.MAX_SAFE_INTEGER)
    )
  }));
}

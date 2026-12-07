export interface QuestionEditorValidationPart {
  key: string;
  acceptedAnswersText: string;
}

export interface QuestionEditorValidationInput {
  questionText: string;
  attachmentCount: number;
  correctAnswer: string;
  parts: QuestionEditorValidationPart[];
  calculationLayoutRequired: boolean;
  calculationLayout: string | null;
}

export interface QuestionEditorFieldErrors {
  questionText: string;
  attachments: string;
  correctAnswer: string;
  parts: string;
  calculationLayout: string;
  partAnswers: Record<string, string>;
}

const EMPTY_ERRORS: QuestionEditorFieldErrors = {
  questionText: "",
  attachments: "",
  correctAnswer: "",
  parts: "",
  calculationLayout: "",
  partAnswers: {}
};

export function emptyQuestionEditorErrors(): QuestionEditorFieldErrors {
  return { ...EMPTY_ERRORS, partAnswers: {} };
}

export function validateQuestionEditor(
  input: QuestionEditorValidationInput
): QuestionEditorFieldErrors {
  const errors = emptyQuestionEditorErrors();
  const hasQuestionText = Boolean(input.questionText.trim());
  const hasAttachments = input.attachmentCount > 0;
  const hasCorrectAnswer = Boolean(input.correctAnswer.trim());
  const hasParts = input.parts.length > 0;

  if (!hasQuestionText && !hasAttachments) {
    errors.questionText = "请填写题干或添加题目图片";
    errors.attachments = "题干和图片至少填写一项";
  }

  if (!hasCorrectAnswer && !hasParts) {
    errors.correctAnswer = "请填写标准答案或添加问题";
    errors.parts = "标准答案和问题至少填写一项";
  }

  if (input.parts.length > 20) {
    errors.parts = "问题最多 20 个";
  }

  for (const [index, part] of input.parts.entries()) {
    const hasAnswer = part.acceptedAnswersText
      .split(/\n|；|;/)
      .some((value) => Boolean(value.trim()));
    if (!hasAnswer) {
      errors.partAnswers[part.key] = `请填写第 ${index + 1} 个问题的标准答案`;
    }
  }

  if (input.attachmentCount > 6) {
    errors.attachments = "题目图片最多 6 张";
  }

  if (input.calculationLayoutRequired && !input.calculationLayout) {
    errors.calculationLayout = "请选择横式、竖式或脱式";
  }

  return errors;
}

export function hasQuestionEditorErrors(errors: QuestionEditorFieldErrors) {
  return Boolean(
    errors.questionText ||
      errors.attachments ||
      errors.correctAnswer ||
      errors.parts ||
      errors.calculationLayout ||
      Object.keys(errors.partAnswers).length
  );
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  hasQuestionEditorErrors,
  validateQuestionEditor
} from "../src/lib/question-editor-validation.ts";
import { answerTypeLabel } from "../src/lib/question-answer-types.ts";
import { normalizeScanCreation } from "../src/lib/question-scan-response.ts";

test("editor requires question text or image and highlights both fields", () => {
  const errors = validateQuestionEditor({
    questionText: "",
    attachmentCount: 0,
    correctAnswer: "12",
    parts: [],
    calculationLayoutRequired: false,
    calculationLayout: null
  });

  assert.equal(errors.questionText, "请填写题干或添加题目图片");
  assert.equal(errors.attachments, "题干和图片至少填写一项");
  assert.equal(errors.correctAnswer, "");
  assert.equal(hasQuestionEditorErrors(errors), true);
});

test("editor accepts either a standard answer or an answered question", () => {
  const answeredPart = validateQuestionEditor({
    questionText: "",
    attachmentCount: 1,
    correctAnswer: "",
    parts: [{ key: "part-1", acceptedAnswersText: "42" }],
    calculationLayoutRequired: false,
    calculationLayout: null
  });
  const standardAnswer = validateQuestionEditor({
    questionText: "1 + 1",
    attachmentCount: 0,
    correctAnswer: "2",
    parts: [],
    calculationLayoutRequired: false,
    calculationLayout: null
  });

  assert.equal(hasQuestionEditorErrors(answeredPart), false);
  assert.equal(hasQuestionEditorErrors(standardAnswer), false);
});

test("editor requires a standard answer for every added question", () => {
  const errors = validateQuestionEditor({
    questionText: "计算下面各题",
    attachmentCount: 0,
    correctAnswer: "",
    parts: [
      { key: "part-1", acceptedAnswersText: "3" },
      { key: "part-2", acceptedAnswersText: " " }
    ],
    calculationLayoutRequired: true,
    calculationLayout: null
  });

  assert.equal(errors.partAnswers["part-1"], undefined);
  assert.equal(errors.partAnswers["part-2"], "请填写第 2 个问题的标准答案");
  assert.equal(errors.calculationLayout, "请选择横式、竖式或脱式");
});

test("answer types always use Chinese labels", () => {
  assert.equal(answerTypeLabel("number"), "数值");
  assert.equal(answerTypeLabel("fraction"), "分数");
  assert.equal(answerTypeLabel("unexpected"), "自动判断");
});

test("scan creation accepts OpenAPI scan objects and legacy scanId envelopes", () => {
  assert.deepEqual(
    normalizeScanCreation({
      id: 7,
      status: "ready",
      statusUrl: "/api/questions/scans/7"
    }),
    { scanId: 7, status: "ready", statusUrl: "/api/questions/scans/7" }
  );
  assert.deepEqual(normalizeScanCreation({ scan: { id: 8, status: "failed" } }), {
    scanId: 8,
    status: "failed",
    statusUrl: undefined
  });
  assert.deepEqual(normalizeScanCreation({ scanId: 9, status: "queued" }), {
    scanId: 9,
    status: "queued",
    statusUrl: undefined
  });
});

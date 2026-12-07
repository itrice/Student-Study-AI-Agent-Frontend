import assert from "node:assert/strict";
import test from "node:test";
import {
  CALCULATION_LAYOUTS,
  QUESTION_TYPES,
  calculationLayoutLabel,
  groupQuestionRecords,
  isChoiceQuestion,
  normalizedCalculationLayout,
  questionTypeLabel,
  supportsCalculationLayout,
  type QuestionType
} from "../src/lib/question-types.ts";

test("题型文案覆盖最终集合", () => {
  assert.equal(QUESTION_TYPES.length, 11);
  assert.equal(questionTypeLabel("calculation"), "计算题");
  assert.equal(questionTypeLabel("word_problem"), "应用题");
  assert.equal(questionTypeLabel("short_answer"), "问答题");
  assert.equal(questionTypeLabel("general"), "未分类");
  assert.equal(questionTypeLabel("unknown" as QuestionType), "未分类");
});

test("计算形式仅属于计算题", () => {
  assert.deepEqual(
    CALCULATION_LAYOUTS.map((item) => item.label),
    ["横式", "竖式", "脱式"]
  );
  assert.equal(calculationLayoutLabel("vertical"), "竖式");
  assert.equal(supportsCalculationLayout("calculation"), true);
  assert.equal(supportsCalculationLayout("word_problem"), false);
  assert.equal(normalizedCalculationLayout("calculation", "vertical"), "vertical");
  assert.equal(normalizedCalculationLayout("word_problem", "vertical"), null);
});

test("选择题归类和题组按组内顺序组织", () => {
  assert.equal(isChoiceQuestion("single_choice"), true);
  assert.equal(isChoiceQuestion("multiple_choice"), true);
  assert.equal(isChoiceQuestion("true_false"), false);

  const records = [
    { id: 3, groupId: 8, groupPosition: 2, groupTitle: "口算练习 1" },
    { id: 1, groupId: null, groupPosition: null },
    { id: 2, groupId: 8, groupPosition: 1, groupTitle: "口算练习 1" }
  ];
  const groups = groupQuestionRecords(records);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].title, "口算练习 1");
  assert.deepEqual(
    groups[0].questions.map((item) => item.id),
    [2, 3]
  );
});

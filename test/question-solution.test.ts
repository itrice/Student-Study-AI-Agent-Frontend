import assert from "node:assert/strict";
import test from "node:test";
import {
  candidateSolutionDraft,
  normalizedSolutionSteps
} from "../src/lib/question-solution.ts";

test("candidate solution prefers answer and falls back to suggestedAnswer", () => {
  assert.deepEqual(
    candidateSolutionDraft({
      answer: "最终答案",
      suggestedAnswer: "旧答案",
      solutionThought: "先化简再计算",
      solutionSteps: ["第一步", "第二步"]
    }),
    {
      answer: "最终答案",
      solutionThought: "先化简再计算",
      solutionSteps: ["第一步", "第二步"]
    }
  );
  assert.equal(
    candidateSolutionDraft({ suggestedAnswer: "兼容答案" }).answer,
    "兼容答案"
  );
});

test("solution steps are submitted in order without blank rows", () => {
  assert.deepEqual(
    normalizedSolutionSteps([
      { text: " 列式 " },
      { text: " " },
      { text: "计算结果" }
    ]),
    ["列式", "计算结果"]
  );
});

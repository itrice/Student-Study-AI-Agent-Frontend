import assert from "node:assert/strict";
import test from "node:test";
import {
  markDictationHeard,
  prepareDictationReviews,
  selectHeardDictationItems
} from "../src/lib/dictation-progress.ts";

const items = [
  { itemId: 101, correct: true },
  { itemId: 102, correct: false },
  { itemId: 103, correct: null }
];

test("未完整听完任何一项时不能生成核对或提交数据", () => {
  assert.deepEqual(selectHeardDictationItems(items, []), []);
  assert.deepEqual(prepareDictationReviews(items, []), {
    reviews: [],
    missingCount: 0
  });
});

test("听完集合只包含完整听完的项，提交严格按该子集生成", () => {
  let heard: number[] = [];
  heard = markDictationHeard(heard, 0, items.length);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0]]);
  assert.deepEqual(prepareDictationReviews(items, heard), {
    reviews: [{ itemId: 101, result: "correct" }],
    missingCount: 0
  });

  heard = markDictationHeard(heard, 1, items.length);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0], items[1]]);
  assert.deepEqual(prepareDictationReviews(items, heard), {
    reviews: [
      { itemId: 101, result: "correct" },
      { itemId: 102, result: "incorrect" }
    ],
    missingCount: 0
  });
});

test("听完状态跨切换保持、去重并保持原批次顺序", () => {
  let heard: number[] = [];
  heard = markDictationHeard(heard, 2, items.length);
  heard = markDictationHeard(heard, 0, items.length);
  heard = markDictationHeard(heard, 2, items.length);
  assert.deepEqual(heard, [0, 2]);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0], items[2]]);
});

test("已听完但未标记的项不能提交，补标后只提交真实确认结果", () => {
  const pending = [
    { itemId: 201, correct: true },
    { itemId: 202, correct: null },
    { itemId: 203, correct: null }
  ];
  assert.deepEqual(prepareDictationReviews(pending, [0, 1]), {
    reviews: [],
    missingCount: 1
  });
  pending[1].correct = false;
  assert.deepEqual(prepareDictationReviews(pending, [0, 1]), {
    reviews: [
      { itemId: 201, result: "correct" },
      { itemId: 202, result: "incorrect" }
    ],
    missingCount: 0
  });
});

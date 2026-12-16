import assert from "node:assert/strict";
import test from "node:test";
import {
  markDictationHeard,
  hasUnheardDictationItems,
  prepareDictationReviews,
  selectHeardDictationItems
} from "../src/lib/dictation-progress.ts";

const items = [
  { itemId: 101, correct: true },
  { itemId: 102, correct: false },
  { itemId: 103, correct: null }
];

test("从未开始朗读任何一项时只得到空核对集合且不能生成提交数据", () => {
  assert.deepEqual(selectHeardDictationItems(items, []), []);
  assert.deepEqual(prepareDictationReviews(items, []), {
    reviews: [],
    unknownCount: 0
  });
});

test("可核对集合包含已开始朗读的项，提交严格按明确标记生成", () => {
  let heard: number[] = [];
  heard = markDictationHeard(heard, 0, items.length);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0]]);
  assert.deepEqual(prepareDictationReviews(items, heard), {
    reviews: [{ itemId: 101, result: "correct" }],
    unknownCount: 0
  });

  heard = markDictationHeard(heard, 1, items.length);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0], items[1]]);
  assert.deepEqual(prepareDictationReviews(items, heard), {
    reviews: [
      { itemId: 101, result: "correct" },
      { itemId: 102, result: "incorrect" }
    ],
    unknownCount: 0
  });
});

test("可核对状态跨切换保持、去重并保持原批次顺序", () => {
  let heard: number[] = [];
  heard = markDictationHeard(heard, 2, items.length);
  heard = markDictationHeard(heard, 0, items.length);
  heard = markDictationHeard(heard, 2, items.length);
  assert.deepEqual(heard, [0, 2]);
  assert.deepEqual(selectHeardDictationItems(items, heard), [items[0], items[2]]);
});

test("未知项不上送，只提交已开始朗读且明确选择正确或错误的项", () => {
  const pending = [
    { itemId: 201, correct: true },
    { itemId: 202, correct: null },
    { itemId: 203, correct: false }
  ];
  assert.deepEqual(prepareDictationReviews(pending, [0, 1, 2]), {
    reviews: [
      { itemId: 201, result: "correct" },
      { itemId: 203, result: "incorrect" }
    ],
    unknownCount: 1
  });
  assert.deepEqual(prepareDictationReviews(pending, [1]), {
    reviews: [],
    unknownCount: 1
  });
});

test("可核对集合少于批次总数时识别为仍有未开始朗读项", () => {
  assert.equal(hasUnheardDictationItems(3, [0, 1]), true);
  assert.equal(hasUnheardDictationItems(3, [0, 1, 2]), false);
  assert.equal(hasUnheardDictationItems(1, []), true);
});

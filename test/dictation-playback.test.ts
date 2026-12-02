import assert from "node:assert/strict";
import test from "node:test";
import {
  dictationPauseSeconds,
  findChineseVoice,
  isChineseVoice,
  unicodeLength
} from "../src/lib/dictation-playback.ts";

test("听写间隔按 Unicode 字符数计算", () => {
  assert.equal(dictationPauseSeconds("山"), 5);
  assert.equal(dictationPauseSeconds("月亮"), 7);
  assert.equal(dictationPauseSeconds("小朋友"), 9);
  assert.equal(dictationPauseSeconds("春暖花开"), 11);
  assert.equal(unicodeLength("𠀀"), 1);
  assert.equal(unicodeLength("𠀀月"), 2);
});

test("只选择可用的中文语音", () => {
  const chinese = { name: "Test", lang: "zh-CN" };
  assert.equal(isChineseVoice(chinese), true);
  assert.equal(
    isChineseVoice({ name: "Microsoft Mandarin", lang: "en-US" }),
    true
  );
  assert.equal(
    findChineseVoice([
      { name: "English", lang: "en-US" },
      chinese
    ]),
    chinese
  );
  assert.equal(
    findChineseVoice([{ name: "English", lang: "en-US" }]),
    null
  );
});

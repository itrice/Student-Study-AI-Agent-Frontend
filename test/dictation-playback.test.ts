import assert from "node:assert/strict";
import test from "node:test";
import {
  dictationPauseSeconds,
  findChineseVoice,
  findEnglishVoice,
  isChineseVoice,
  unicodeLength
} from "../src/lib/dictation-playback.ts";
import {
  chineseAudioHash,
  chineseAudioUrl,
  englishAudioHash,
  englishAudioUrl,
  loadVocabAudioManifest,
  resetVocabAudioManifestCache
} from "../src/lib/vocab-audio.ts";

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

test("英语兜底只选择可用英语语音", () => {
  const english = { name: "Test", lang: "en-US" };
  assert.equal(
    findEnglishVoice([
      { name: "中文", lang: "zh-CN" },
      english
    ]),
    english
  );
  assert.equal(findEnglishVoice([{ name: "中文", lang: "zh-CN" }]), null);
});

test("中文语音按完整词条查找并生成固定路径", () => {
  const manifest = {
    version: 1,
    zh: { 山: "abc123", 月亮: "def456" },
    en: { apple: "fedcba" }
  };
  assert.equal(chineseAudioHash(manifest, "山"), "abc123");
  assert.equal(chineseAudioHash(manifest, " 月亮 "), "def456");
  assert.equal(chineseAudioHash(manifest, "月"), null);
  assert.equal(chineseAudioUrl("abc123"), "/vocab-audio/zh/abc123.mp3");
  assert.equal(englishAudioHash(manifest, " Apple "), "fedcba");
  assert.equal(englishAudioUrl("fedcba"), "/vocab-audio/en/fedcba.mp3");
});

test("manifest 加载失败后可以重试", async () => {
  resetVocabAudioManifestCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    if (calls === 1) return new Response(null, { status: 404 });
    return Response.json({
      version: 1,
      zh: { 山: "abc123" },
      en: { mountain: "def456" }
    });
  };
  await assert.rejects(() => loadVocabAudioManifest(fetcher));
  const manifest = await loadVocabAudioManifest(fetcher);
  assert.equal(manifest.zh["山"], "abc123");
  assert.equal(calls, 2);
});

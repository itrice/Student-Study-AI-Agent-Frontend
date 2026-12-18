export type DictationSubject = "chinese" | "english";

export interface DictationSubjectCopy {
  label: string;
  program: string;
  pageDescription: string;
  loading: string;
  tabsAria: string;
  newTab: string;
  reviewTab: string;
  newHeading: string;
  newDone: string;
  noNew: string;
  noReviewActive: string;
  noReviewMastered: string;
  newPhase: string;
  reviewPhase: string;
  currentAudioMissing: string;
  playRetry: string;
  settingsMissing: string;
  planInvalid: string;
  planError: string;
  planEmpty: string;
  planDurationMissing: string;
  planLoadError: string;
  pinyinFallback: string;
  settingsButton: string;
  settingsFallback: string;
  returnButton: string;
  readButton: string;
  markAria: string;
  needsBookChoice: boolean;
}

export const DICTATION_COPY: Record<
  DictationSubject,
  DictationSubjectCopy
> = {
  chinese: {
    label: "语文",
    program: "字词训练营",
    pageDescription: "语文今日新字词、复习和逐条听写。",
    loading: "正在加载字词训练营…",
    tabsAria: "字词训练内容",
    newTab: "今日新字词",
    reviewTab: "复习已学字词",
    newHeading: "今天的新字词",
    newDone: "今天的新字词已完成。",
    noNew: "今天没有安排新字词。",
    noReviewActive: "暂无未掌握字词",
    noReviewMastered: "暂无已掌握字词",
    newPhase: "今日新字词",
    reviewPhase: "复习已学字词",
    currentAudioMissing: "当前字词缺少可朗读内容。",
    playRetry: "播放未开始，请点击“朗读当前字词”重试或使用手动听写。",
    settingsMissing:
      "家长还没有选择语文教材。请前往家长设置完成选择。",
    planInvalid: "当前语文教材已失效，请家长重新选择。",
    planError: "语文训练计划暂时无法加载。",
    planEmpty: "当前语文教材还没有字词，请家长重新选择教材。",
    planDurationMissing: "家长还没有设置语文训练完成天数。",
    planLoadError: "字词训练营加载失败。",
    pinyinFallback: "暂无拼音",
    settingsButton: "去家长设置",
    settingsFallback: "请联系家长进入“家长设置 → 语文”完成配置。",
    returnButton: "返回字词训练营",
    readButton: "朗读当前字词",
    markAria: "标记当前字词",
    needsBookChoice: false
  },
  english: {
    label: "英语",
    program: "单词训练营",
    pageDescription: "英语今日新词、复习和逐词听写。",
    loading: "正在加载单词训练营…",
    tabsAria: "单词训练内容",
    newTab: "今日新词",
    reviewTab: "复习已学单词",
    newHeading: "今天的新词",
    newDone: "今天的新词已完成。",
    noNew: "今天没有安排新词。",
    noReviewActive: "暂无未掌握单词",
    noReviewMastered: "暂无已掌握单词",
    newPhase: "今日新词",
    reviewPhase: "复习已学单词",
    currentAudioMissing: "当前单词缺少可朗读内容。",
    playRetry: "播放未开始，请点击“朗读当前单词”重试或使用手动听写。",
    settingsMissing: "家长还没有选择英语词书。请前往家长设置完成选择。",
    planInvalid: "当前英语词书已失效，请家长重新选择。",
    planError: "英语训练计划暂时无法加载。",
    planEmpty: "当前英语词书还没有单词，请家长重新选择词书。",
    planDurationMissing: "家长还没有设置英语训练完成天数。",
    planLoadError: "单词训练营加载失败。",
    pinyinFallback: "暂无音标",
    settingsButton: "去家长设置",
    settingsFallback: "请联系家长进入“家长设置 → 英语”完成配置。",
    returnButton: "返回单词训练营",
    readButton: "朗读当前单词",
    markAria: "标记当前单词",
    needsBookChoice: true
  }
};

export function dictationKindLabel(
  subject: DictationSubject,
  item: { kind?: string | null; listType?: string | null }
): string {
  if (subject === "english") return item.listType || "单词";
  if (item.kind === "char") return "字";
  if (item.kind === "word" || item.listType === "词语") return "词语";
  return item.listType || "字词";
}

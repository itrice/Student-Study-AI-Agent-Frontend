<script lang="ts">
  import { onMount, tick } from "svelte";
  import { api } from "../api";
  import {
    dictationPauseSeconds,
    findChineseVoice,
    findEnglishVoice
  } from "../dictation-playback";
  import { runDoubleRead } from "../dictation-cycle";
  import {
    hasUnheardDictationItems,
    markDictationHeard,
    prepareDictationReviews,
    selectHeardDictationItems
  } from "../dictation-progress";
  import {
    chineseAudioHash,
    chineseAudioUrl,
    englishAudioHash,
    englishAudioUrl,
    loadVocabAudioManifest,
    type VocabAudioManifest
  } from "../vocab-audio";
  import {
    DICTATION_COPY,
    dictationKindLabel,
    type DictationSubject
  } from "../dictation-subject";

  let { subject }: { subject: DictationSubject } = $props();
  let copy = $derived(DICTATION_COPY[subject]);

  type ReviewStatus = "active" | "mastered";
  type ViewMode = "new" | "review";
  type PageKind = "dictation" | "grading" | "list" | "result";
  type PlaybackMode = "auto" | "manual";
  type ReadStage = "idle" | "read1" | "gap" | "read2";
  type PlaybackState =
    | "idle"
    | "speaking"
    | "waiting"
    | "paused"
    | "error"
    | "finished";
  type PlaybackResult = {
    ok: boolean;
    cancelled?: boolean;
    message?: string;
  };

  interface VocabSettings {
    textbooks: Record<DictationSubject, number | null>;
  }

  interface WordItem {
    itemId: number | null;
    termId: number;
    term: string;
    word?: string;
    pinyin?: string | null;
    phonetic?: string | null;
    meaning?: string | null;
    kind: "char" | "word" | null;
    listType: string | null;
    unitId: number | null;
    unitName: string | null;
    lessonId: number | null;
    lessonName: string | null;
  }

  interface TrainingPlan {
    subject: DictationSubject;
    textbookId: number;
    textbookName: string;
    totalWords: number;
    remainingNewWords: number;
    durationDays: number | null;
    daysRemaining: number | null;
    recommendedDays: number;
    todayNewCount: number;
    todayNewWords: WordItem[];
    dueReviewCount: number;
    activeReviewCount: number;
    masteredReviewCount: number;
  }

  interface PageInfo {
    page: number;
    pageSize: number;
    total: number;
    hasNext: boolean;
  }

  interface ItemsResponse {
    items: WordItem[];
    total: number;
    page: number;
    pageSize: number;
    hasNext: boolean;
  }

  interface DictationItem extends WordItem {
    itemId: number;
    occurrenceId: number | null;
    prompt: string;
    answer: string;
    detail: string;
    meaning: string;
  }

  interface GradingItem extends DictationItem {
    correct: boolean | null;
  }

  let loading = $state(true);
  let busy = $state(false);
  let configurationIssue = $state("");
  let configurationNeedsBook = $state(false);
  let actionMessage = $state("");
  let plan = $state<TrainingPlan | null>(null);
  let settings = $state<VocabSettings | null>(null);
  let pageSize = $state(10);
  let mode = $state<ViewMode>("new");
  let reviewStatus = $state<ReviewStatus>("active");
  let todayPage = $state(1);
  let reviewPage = $state(1);
  let itemsByStatus = $state<Record<ReviewStatus, WordItem[]>>({
    active: [],
    mastered: []
  });
  let pagesByStatus = $state<Record<ReviewStatus, PageInfo>>({
    active: { page: 1, pageSize: 10, total: 0, hasNext: false },
    mastered: { page: 1, pageSize: 10, total: 0, hasNext: false }
  });
  let phase = $state<PageKind>("list");
  let dictationSource = $state<"new" | "review">("new");
  let grading = $state<GradingItem[]>([]);
  let heardIndexes = $state<number[]>([]);
  let gradingIndex = $state(0);
  let resultMessage = $state("");
  let playbackMode = $state<PlaybackMode>("manual");
  let playbackState = $state<PlaybackState>("idle");
  let readStage = $state<ReadStage>("idle");
  let autoPaused = $state(false);
  let playbackNotice = $state("");
  let countdownSeconds = $state<number | null>(null);
  let showUnfinishedSubmitConfirm = $state(false);
  let flowCompleted = $state(false);
  let showExitConfirm = $state(false);
  let returnButton = $state<HTMLButtonElement | null>(null);
  let continueExitButton = $state<HTMLButtonElement | null>(null);
  let cancelUnfinishedSubmitButton = $state<HTMLButtonElement | null>(null);
  let requestId = 0;
  let speechToken = 0;
  let playbackCleanup: (() => void) | null = null;
  let waitTimer: number | null = null;
  let waitResolve: ((completed: boolean) => void) | null = null;
  let countdownDeadline = 0;
  const preloadedAudio = new Map<string, HTMLAudioElement>();
  const MAX_PRELOADED_AUDIO = 4;

  let todayWords = $derived(plan?.todayNewWords || []);
  let todayPageCount = $derived(
    Math.max(1, Math.ceil(todayWords.length / pageSize))
  );
  let visibleTodayWords = $derived(
    todayWords.slice((todayPage - 1) * pageSize, todayPage * pageSize)
  );
  let currentItems = $derived(itemsByStatus[reviewStatus]);
  let currentPageInfo = $derived(pagesByStatus[reviewStatus]);
  let activeGradingItems = $derived(
    phase === "grading"
      ? selectHeardDictationItems(grading, heardIndexes)
      : grading
  );
  let currentGrading = $derived(activeGradingItems[gradingIndex]);
  let markedCount = $derived(
    activeGradingItems.filter((entry) => entry.correct !== null).length
  );
  let playbackStatusText = $derived.by(() => {
    if (playbackState === "speaking") {
      return readStage === "read2" ? "正在第 2 遍朗读" : "正在播放";
    }
    if (playbackState === "waiting") {
      if (readStage === "gap") {
        return `${countdownSeconds ?? 0} 秒后播放第 2 遍`;
      }
      return `${countdownSeconds ?? 0} 秒后进入下一词`;
    }
    if (playbackState === "paused") {
      return "自动播放已暂停";
    }
    return "";
  });
  let parentSettingsLink = $derived(`/parent/${subject}`);

  function kindLabel(item: WordItem): string {
    return dictationKindLabel(subject, item);
  }

  function currentAnswerText(item: GradingItem | undefined): string {
    return (item?.answer || item?.term || "").trim();
  }

  function speechSupported(): boolean {
    return (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      "SpeechSynthesisUtterance" in window
    );
  }

  async function loadSubjectVoice(): Promise<SpeechSynthesisVoice | null> {
    if (!speechSupported()) return null;
    const speech = window.speechSynthesis;
    let voices = speech.getVoices();
    if (!voices.length) {
      await new Promise<void>((resolve) => {
        let settled = false;
        let timer = 0;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          speech.removeEventListener("voiceschanged", finish);
          resolve();
        };
        timer = window.setTimeout(finish, 1000);
        speech.addEventListener("voiceschanged", finish, { once: true });
      });
      voices = speech.getVoices();
    }
    return subject === "chinese"
      ? findChineseVoice(voices)
      : findEnglishVoice(voices);
  }

  function audioHash(
    manifest: VocabAudioManifest,
    text: string
  ): string | null {
    return subject === "chinese"
      ? chineseAudioHash(manifest, text)
      : englishAudioHash(manifest, text);
  }

  function audioUrl(hash: string): string {
    return subject === "chinese"
      ? chineseAudioUrl(hash)
      : englishAudioUrl(hash);
  }

  async function playPrebuiltAudio(
    text: string,
    token: number
  ): Promise<PlaybackResult | null> {
    let manifest;
    try {
      manifest = await loadVocabAudioManifest();
    } catch {
      return null;
    }
    if (token !== speechToken) return { ok: false, cancelled: true };

    const hash = audioHash(manifest, text);
    if (!hash) return null;
    const url = audioUrl(hash);
    let audio = preloadedAudio.get(url);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = "auto";
      preloadedAudio.set(url, audio);
    }

    try {
      audio.currentTime = 0;
    } catch {
      // Some browsers do not allow seeking before metadata is ready.
    }

    return new Promise((resolve) => {
      let settled = false;
      const startTimer = window.setTimeout(() => finish(false), 4000);

      const stopAudio = () => {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore reset failures for media that failed before metadata loaded.
        }
      };
      const finish = (ok: boolean, cancelled = false) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(startTimer);
        if (!ok) stopAudio();
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        if (playbackCleanup === cleanup) playbackCleanup = null;
        resolve({ ok, cancelled });
      };
      const cleanup = () => finish(false, true);
      playbackCleanup = cleanup;

      audio.onplaying = () => window.clearTimeout(startTimer);
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.play().catch(() => finish(false));
    });
  }

  async function playBrowserSpeech(
    text: string,
    token: number
  ): Promise<PlaybackResult> {
    if (!text) {
      return { ok: false, message: copy.currentAudioMissing };
    }
    if (!speechSupported()) {
      return {
        ok: false,
        message: "当前设备无法播放语音，请使用手动听写。"
      };
    }

    const voice = await loadSubjectVoice();
    if (token !== speechToken) return { ok: false, cancelled: true };
    if (!voice) {
      return {
        ok: false,
        message: "当前设备无法播放语音，请使用手动听写。"
      };
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice.lang || (subject === "chinese" ? "zh-CN" : "en-US");
    utterance.voice = voice;
    utterance.rate = 0.86;

    return new Promise((resolve) => {
      let settled = false;
      const startTimer = window.setTimeout(() => {
        finish(
          false,
          copy.playRetry
        );
      }, 3000);

      const finish = (
        ok: boolean,
        message?: string,
        cancelled = false
      ) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(startTimer);
        if (playbackCleanup === cleanup) playbackCleanup = null;
        resolve({ ok, message, cancelled });
      };
      const cleanup = () => finish(false, undefined, true);
      playbackCleanup = cleanup;

      utterance.onstart = () => window.clearTimeout(startTimer);
      utterance.onend = () => finish(true);
      utterance.onerror = (event) => {
        const cancelled =
          event.error === "canceled" || event.error === "interrupted";
        finish(
          false,
          cancelled
            ? undefined
            : "播放失败，请重试或使用手动听写。",
          cancelled
        );
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    });
  }

  async function playDictationSpeech(
    text: string,
    onReadStarted?: () => void,
    rounds = 2
  ): Promise<PlaybackResult> {
    if (!text) {
      return { ok: false, message: copy.currentAudioMissing };
    }
    const token = ++speechToken;
    const preferred = await resolveSpeechSource(text);
    if (token !== speechToken) return { ok: false, cancelled: true };
    // 同一次双次朗读固定使用同一语音来源：首轮降级后，第 2 轮沿用降级结果。
    let activeSource: "prebuilt" | "browser" = preferred;

    const outcome = await runDoubleRead({
      rounds,
      playOnce: async (round) => {
        if (token !== speechToken) return { ok: false, cancelled: true };
        if (round === 1) onReadStarted?.();
        readStage = round === 1 ? "read1" : "read2";
        playbackState = "speaking";
        countdownSeconds = null;
        const result = await playOneRound(text, activeSource, token);
        if (
          !result.ok &&
          !result.cancelled &&
          activeSource === "prebuilt" &&
          token === speechToken
        ) {
          activeSource = "browser";
          return playOneRound(text, activeSource, token);
        }
        return result;
      },
      waitGap: async (milliseconds) => {
        if (token !== speechToken) return false;
        readStage = "gap";
        playbackState = "waiting";
        const completed = await waitForDictationInterval(milliseconds);
        if (token !== speechToken) return false;
        return completed;
      }
    });
    if (token === speechToken) {
      readStage = "idle";
      if (outcome.ok) playbackState = "idle";
    }
    if (outcome.cancelled) return { ok: false, cancelled: true };
    if (!outcome.ok) return { ok: false, message: outcome.message };
    return { ok: true };
  }

  async function resolveSpeechSource(
    text: string
  ): Promise<"prebuilt" | "browser"> {
    try {
      const manifest = await loadVocabAudioManifest();
      if (audioHash(manifest, text)) return "prebuilt";
    } catch {
      // 语音包不可用时继续使用浏览器语音兜底。
    }
    return "browser";
  }

  async function playOneRound(
    text: string,
    source: "prebuilt" | "browser",
    token: number
  ): Promise<PlaybackResult> {
    if (source === "prebuilt") {
      const prebuilt = await playPrebuiltAudio(text, token);
      if (prebuilt && (prebuilt.ok || prebuilt.cancelled)) return prebuilt;
      if (token !== speechToken) return { ok: false, cancelled: true };
      return { ok: false, message: "预生成语音播放失败。" };
    }
    return playBrowserSpeech(text, token);
  }

  function cancelPlayback(): void {
    speechToken += 1;
    if (playbackCleanup) {
      const cleanup = playbackCleanup;
      playbackCleanup = null;
      cleanup();
    }
    if (waitTimer) {
      window.clearInterval(waitTimer);
      waitTimer = null;
    }
    if (waitResolve) {
      const resolve = waitResolve;
      waitResolve = null;
      resolve(false);
    }
    countdownSeconds = null;
    readStage = "idle";
    if (speechSupported()) window.speechSynthesis.cancel();
  }

  async function preloadUpcomingAudio(
    items: readonly GradingItem[],
    startIndex: number
  ): Promise<void> {
    let manifest;
    try {
      manifest = await loadVocabAudioManifest();
    } catch {
      return;
    }
    for (const item of items.slice(
      startIndex,
      startIndex + MAX_PRELOADED_AUDIO
    )) {
      const text = currentAnswerText(item);
      const hash = audioHash(manifest, text);
      if (!hash) continue;
      const url = audioUrl(hash);
      if (preloadedAudio.has(url)) continue;
      const audio = new Audio(url);
      audio.preload = "auto";
      preloadedAudio.set(url, audio);
      audio.load();
    }
    while (preloadedAudio.size > MAX_PRELOADED_AUDIO) {
      const oldestUrl = preloadedAudio.keys().next().value;
      if (!oldestUrl) break;
      const oldest = preloadedAudio.get(oldestUrl);
      oldest?.pause();
      oldest?.removeAttribute("src");
      oldest?.load();
      preloadedAudio.delete(oldestUrl);
    }
  }

  function clearPreloadedAudio(): void {
    for (const audio of preloadedAudio.values()) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    preloadedAudio.clear();
  }

  function waitForDictationInterval(milliseconds: number): Promise<boolean> {
    countdownDeadline = Date.now() + milliseconds;
    countdownSeconds = Math.ceil(milliseconds / 1000);
    return new Promise((resolve) => {
      const finish = (completed: boolean) => {
        if (!waitResolve) return;
        waitResolve = null;
        if (waitTimer) {
          window.clearInterval(waitTimer);
          waitTimer = null;
        }
        countdownSeconds = null;
        resolve(completed);
      };
      waitResolve = finish;
      waitTimer = window.setInterval(() => {
        const remaining = Math.max(0, countdownDeadline - Date.now());
        countdownSeconds = Math.ceil(remaining / 1000);
        if (remaining <= 0) finish(true);
      }, 250);
    });
  }

  function reportPlaybackFailure(message: string): void {
    playbackState = "error";
    countdownSeconds = null;
    if (playbackMode === "auto") autoPaused = true;
    playbackNotice = message;
  }

  async function speakCurrentOnce(rounds = 2): Promise<void> {
    const index = gradingIndex;
    const text = currentAnswerText(currentGrading);
    if (!text) return;
    cancelPlayback();
    playbackNotice = "";
    playbackState = "speaking";
    const result = await playDictationSpeech(
      text,
      () => {
        if (phase === "dictation" && gradingIndex === index) {
          recordHeardItem(index);
        }
      },
      rounds
    );
    if (result.cancelled) return;
    if (!result.ok) {
      reportPlaybackFailure(result.message || "朗读失败，请重试。");
      return;
    }
    const completedCurrent =
      phase === "dictation" &&
      gradingIndex === index &&
      result.ok;
    playbackState = "idle";
    if (completedCurrent && index === grading.length - 1) {
      startGrading();
    }
  }

  function recordHeardItem(index: number): void {
    if (phase !== "dictation") return;
    heardIndexes = markDictationHeard(
      heardIndexes,
      index,
      grading.length
    );
  }

  async function runAutoPlayback(): Promise<void> {
    if (
      phase !== "dictation" ||
      playbackMode !== "auto" ||
      autoPaused ||
      flowCompleted ||
      !currentGrading
    ) {
      return;
    }

    const index = gradingIndex;
    const text = currentAnswerText(currentGrading);
    playbackState = "speaking";
    countdownSeconds = null;
    playbackNotice = "";
    const result = await playDictationSpeech(text, () => {
      if (
        phase === "dictation" &&
        playbackMode === "auto" &&
        gradingIndex === index
      ) {
        recordHeardItem(index);
      }
    });
    if (
      result.cancelled ||
      phase !== "dictation" ||
      playbackMode !== "auto" ||
      autoPaused ||
      flowCompleted ||
      gradingIndex !== index
    ) {
      return;
    }
    if (!result.ok) {
      reportPlaybackFailure(result.message || "朗读失败，请重试。");
      return;
    }
    const pauseSeconds = dictationPauseSeconds(text);
    playbackState = "waiting";
    const intervalCompleted = await waitForDictationInterval(
      pauseSeconds * 1000
    );
    if (
      !intervalCompleted ||
      phase !== "dictation" ||
      playbackMode !== "auto" ||
      autoPaused ||
      flowCompleted ||
      gradingIndex !== index
    ) {
      return;
    }

    if (index >= grading.length - 1) {
      startGrading();
      return;
    }

    gradingIndex = index + 1;
    void preloadUpcomingAudio(grading, gradingIndex);
    await tick();
    await runAutoPlayback();
  }

  async function startAutoPlayback(): Promise<void> {
    if (
      playbackMode === "auto" &&
      !autoPaused &&
      (playbackState === "speaking" || playbackState === "waiting")
    ) {
      return;
    }
    cancelPlayback();
    playbackMode = "auto";
    autoPaused = false;
    playbackState = "idle";
    playbackNotice = "";
    flowCompleted = false;
    showUnfinishedSubmitConfirm = false;
    await runAutoPlayback();
  }

  function selectManualPlayback(): void {
    cancelPlayback();
    playbackMode = "manual";
    autoPaused = false;
    playbackState = "idle";
    playbackNotice = "";
  }

  function pauseAutoPlayback(): void {
    if (
      playbackMode !== "auto" ||
      autoPaused ||
      flowCompleted ||
      (playbackState !== "speaking" && playbackState !== "waiting")
    ) {
      return;
    }
    cancelPlayback();
    autoPaused = true;
    playbackState = "paused";
    countdownSeconds = null;
    playbackNotice = "";
  }

  async function resumeAutoPlayback(): Promise<void> {
    if (playbackMode !== "auto" || !autoPaused || flowCompleted) return;
    autoPaused = false;
    playbackState = "idle";
    playbackNotice = "";
    cancelPlayback();
    await runAutoPlayback();
  }

  async function handleReadCurrent(): Promise<void> {
    if (!currentGrading || busy) return;
    if (phase === "grading") {
      await speakCurrentOnce(1);
      return;
    }
    if (playbackMode === "auto" && !autoPaused && !flowCompleted) {
      cancelPlayback();
      await runAutoPlayback();
      return;
    }
    await speakCurrentOnce();
  }

  function startGrading(): void {
    if (phase !== "dictation") return;
    const heardItems = selectHeardDictationItems(grading, heardIndexes);
    cancelPlayback();
    playbackState = "idle";
    readStage = "idle";
    autoPaused = false;
    flowCompleted = true;
    showUnfinishedSubmitConfirm = false;
    actionMessage = "";
    playbackNotice = "";
    phase = "grading";
    gradingIndex = 0;
    void preloadUpcomingAudio(heardItems, 0);
  }

  function finishDictationEarly(): void {
    startGrading();
  }

  function continueDictation(): void {
    if (phase !== "grading" || activeGradingItems.length) return;
    cancelPlayback();
    autoPaused = false;
    playbackState = "idle";
    flowCompleted = false;
    showUnfinishedSubmitConfirm = false;
    actionMessage = "";
    playbackNotice = "";
    gradingIndex = 0;
    phase = "dictation";
  }

  async function speak(text: string) {
    if (!text) return;
    actionMessage = "";
    const result = await playDictationSpeech(text, undefined, 1);
    if (result.cancelled) return;
    if (!result.ok) actionMessage = result.message || "朗读失败，请重试。";
  }

  async function loadSubjectReviewItems() {
    if (!plan) return;
    const loadStatus = async (status: ReviewStatus) => {
      const requestedPage = status === reviewStatus ? reviewPage : 1;
      const params = new URLSearchParams({
        subject,
        status,
        scope: "textbook",
        // 只有提交过听写或复习结果的词才算“已学”；
        // 仅导入词书、只出现在今日新词的字词不进入复习已学。
        learned: "true",
        page: String(requestedPage),
        pageSize: String(pageSize)
      });
      return api<ItemsResponse>(`/vocab/items?${params.toString()}`);
    };
    const [active, mastered] = await Promise.all([
      loadStatus("active"),
      loadStatus("mastered")
    ]);
    itemsByStatus = {
      active: active.items,
      mastered: mastered.items
    };
    pagesByStatus = {
      active: {
        page: active.page,
        pageSize: active.pageSize,
        total: active.total,
        hasNext: active.hasNext
      },
      mastered: {
        page: mastered.page,
        pageSize: mastered.pageSize,
        total: mastered.total,
        hasNext: mastered.hasNext
      }
    };
    if (reviewStatus === "active") reviewPage = active.page;
    else reviewPage = mastered.page;
  }

  async function loadPage() {
    const currentRequest = ++requestId;
    loading = true;
    configurationIssue = "";
    configurationNeedsBook = false;
    actionMessage = "";
    plan = null;
    itemsByStatus = { active: [], mastered: [] };
    try {
      settings = await api<VocabSettings>("/vocab/settings");
      const textbookId = settings.textbooks[subject];
      if (!textbookId) {
        if (copy.needsBookChoice) configurationNeedsBook = true;
        else configurationIssue = copy.settingsMissing;
        return;
      }
      try {
        const nextPlan = await api<TrainingPlan>(
          `/vocab/training-plan?subject=${subject}&textbookId=${textbookId}`
        );
        if (currentRequest !== requestId) return;
        plan = nextPlan;
      } catch (error) {
        if (currentRequest !== requestId) return;
        const status = (error as Error & { status?: number }).status;
        configurationIssue =
          status === 404
            ? copy.planInvalid
            : copy.planError;
        return;
      }
      if (!plan.totalWords) {
        configurationIssue = copy.planEmpty;
        return;
      }
      if (!plan.durationDays) {
        configurationIssue = copy.planDurationMissing;
        return;
      }
      todayPage = 1;
      reviewPage = 1;
      await loadSubjectReviewItems();
    } catch (error) {
      if (currentRequest === requestId) {
        configurationIssue =
          error instanceof Error ? error.message : copy.planLoadError;
      }
    } finally {
      if (currentRequest === requestId) loading = false;
    }
  }

  async function switchReviewStatus(status: ReviewStatus) {
    if (busy || status === reviewStatus) return;
    reviewStatus = status;
    reviewPage = 1;
    busy = true;
    try {
      await loadSubjectReviewItems();
    } catch (error) {
      actionMessage =
        error instanceof Error ? error.message : "复习列表加载失败。";
    } finally {
      busy = false;
    }
  }

  async function moveReviewPage(direction: -1 | 1) {
    const info = pagesByStatus[reviewStatus];
    const nextPage = info.page + direction;
    const pageCount = Math.max(1, Math.ceil(info.total / info.pageSize));
    if (nextPage < 1 || nextPage > pageCount || busy) return;
    reviewPage = nextPage;
    busy = true;
    try {
      await loadSubjectReviewItems();
    } catch (error) {
      actionMessage =
        error instanceof Error ? error.message : "复习列表加载失败。";
    } finally {
      busy = false;
    }
  }

  async function startDictation(source: "new" | "review") {
    if (busy || !plan) return;
    busy = true;
    actionMessage = "";
    try {
      const params = new URLSearchParams({
        subject,
        scope: source
      });
      if (source === "review") {
        params.set("status", reviewStatus);
      }
      const data = await api<{ items: DictationItem[] }>(
        `/vocab/dictation?${params.toString()}`
      );
      if (!data.items.length) {
        actionMessage =
          source === "new" ? copy.noNew : copy.noReviewActive;
        return;
      }
      dictationSource = source;
      grading = data.items.map((item) => ({ ...item, correct: null }));
      heardIndexes = [];
      gradingIndex = 0;
      resultMessage = "";
      cancelPlayback();
      clearPreloadedAudio();
      playbackMode = "manual";
      playbackState = "idle";
      readStage = "idle";
      autoPaused = false;
      playbackNotice = "";
      showUnfinishedSubmitConfirm = false;
      flowCompleted = false;
      showExitConfirm = false;
      phase = "dictation";
      void preloadUpcomingAudio(grading, 0);
    } catch (error) {
      actionMessage =
        error instanceof Error ? error.message : "听写队列加载失败。";
    } finally {
      busy = false;
    }
  }

  function markCurrent(correct: boolean | null) {
    if (phase !== "grading") return;
    const current = currentGrading;
    if (!current) return;
    current.correct = correct;
    if (correct !== null) actionMessage = "";
  }

  async function moveDictation(direction: -1 | 1): Promise<void> {
    const items = activeGradingItems;
    const next = gradingIndex + direction;
    if (next < 0 || next >= items.length) return;
    cancelPlayback();
    gradingIndex = next;
    playbackNotice = "";
    playbackState = "idle";
    readStage = "idle";
    void preloadUpcomingAudio(items, next);
    await tick();
    if (phase !== "dictation" || gradingIndex !== next) return;

    if (playbackMode === "auto") {
      autoPaused = false;
      await runAutoPlayback();
      return;
    }
    if (playbackMode === "manual") await speakCurrentOnce();
  }

  async function handleDictationNext(): Promise<void> {
    if (
      playbackMode === "manual" &&
      gradingIndex === activeGradingItems.length - 1
    ) {
      startGrading();
      return;
    }
    await moveDictation(1);
  }

  async function submitDictation() {
    if (busy || phase !== "grading") return;
    const prepared = prepareDictationReviews(grading, heardIndexes);
    if (!prepared.reviews.length) {
      actionMessage = activeGradingItems.length
        ? "请至少标记一个已听完项，再提交。"
        : "还没有可提交的内容，请继续听写。";
      return;
    }
    actionMessage = "";
    if (hasUnheardDictationItems(grading.length, heardIndexes)) {
      showUnfinishedSubmitConfirm = true;
      await tick();
      cancelUnfinishedSubmitButton?.focus();
      return;
    }
    await performDictationSubmit();
  }

  function cancelUnfinishedSubmit(): void {
    showUnfinishedSubmitConfirm = false;
  }

  async function confirmUnfinishedSubmit(): Promise<void> {
    showUnfinishedSubmitConfirm = false;
    await performDictationSubmit();
  }

  async function performDictationSubmit(): Promise<void> {
    if (busy || phase !== "grading") return;
    const prepared = prepareDictationReviews(grading, heardIndexes);
    if (!prepared.reviews.length) {
      actionMessage = activeGradingItems.length
        ? "请至少标记一个已听完项，再提交。"
        : "还没有可提交的内容，请继续听写。";
      return;
    }
    cancelPlayback();
    showUnfinishedSubmitConfirm = false;
    actionMessage = "";
    const reviews = prepared.reviews;
    busy = true;
    try {
      for (let index = 0; index < reviews.length; index += 200) {
        await api("/vocab/reviews", {
          method: "POST",
          body: JSON.stringify({ reviews: reviews.slice(index, index + 200) })
        });
      }
      const correctCount = reviews.filter(
        (entry) => entry.result === "correct"
      ).length;
      resultMessage = `已提交 ${reviews.length} 个：正确 ${correctCount} 个，错误 ${
        reviews.length - correctCount
      } 个。`;
      phase = "result";
      heardIndexes = [];
      grading = [];
      gradingIndex = 0;
      await loadPage();
    } catch (error) {
      actionMessage =
        error instanceof Error ? error.message : "听写结果提交失败。";
    } finally {
      busy = false;
    }
  }

  function returnToList() {
    cancelPlayback();
    clearPreloadedAudio();
    showExitConfirm = false;
    phase = "list";
    mode = dictationSource === "review" ? "review" : "new";
    actionMessage = "";
    playbackNotice = "";
    playbackState = "idle";
    countdownSeconds = null;
    showUnfinishedSubmitConfirm = false;
    flowCompleted = false;
    grading = [];
    heardIndexes = [];
    gradingIndex = 0;
  }

  async function requestExitDictation(): Promise<void> {
    showExitConfirm = true;
    await tick();
    continueExitButton?.focus();
  }

  async function cancelExitDictation(): Promise<void> {
    showExitConfirm = false;
    await tick();
    returnButton?.focus();
  }

  function confirmExitDictation(): void {
    returnToList();
  }

  onMount(() => {
    const media = window.matchMedia("(max-width: 620px)");
    const updatePageSize = () => {
      const nextSize = media.matches ? 6 : 10;
      if (nextSize === pageSize) return;
      pageSize = nextSize;
      todayPage = 1;
      reviewPage = 1;
      if (plan) {
        loadSubjectReviewItems().catch(() => undefined);
      }
    };
    updatePageSize();
    media.addEventListener("change", updatePageSize);
    void loadVocabAudioManifest().catch(() => undefined);
    const stopWhenHidden = () => {
      if (document.visibilityState === "hidden") {
        if (playbackMode === "auto" && phase === "dictation") {
          pauseAutoPlayback();
        } else {
          cancelPlayback();
          playbackState = "idle";
        }
      }
    };
    document.addEventListener("visibilitychange", stopWhenHidden);
    loadPage();
    return () => {
      media.removeEventListener("change", updatePageSize);
      document.removeEventListener("visibilitychange", stopWhenHidden);
      cancelPlayback();
      clearPreloadedAudio();
    };
  });
</script>

<svelte:head>
  <title>{copy.program} · 学习中心</title>
  <meta
    name="description"
    content={copy.pageDescription}
  />
</svelte:head>

<section class={`dictation-page ${subject}-page`} aria-labelledby="dictation-title">
  <header class="training-heading">
    <div>
      <h1 id="dictation-title">
        <span class="subject-name">{copy.label}</span>
        <span class="title-separator" aria-hidden="true">·</span>
        <span>{copy.program}</span>
      </h1>
    </div>
    {#if plan}
      <div class="plan-summary" aria-label="训练计划摘要">
        <strong>{plan.textbookName}</strong>
        <span>已学 {plan.totalWords - plan.remainingNewWords}/{plan.totalWords}</span>
        <span>剩余 {plan.daysRemaining ?? 0} 天</span>
      </div>
    {/if}
  </header>

  {#if loading}
    <div class="training-message" aria-live="polite">{copy.loading}</div>
  {:else if configurationIssue || configurationNeedsBook}
    <div class="training-message configuration-message">
      <span class="message-mark" aria-hidden="true">!</span>
      <h2>{configurationNeedsBook ? "先选择词书" : "请家长先完成设置"}</h2>
      {#if !configurationNeedsBook}<p>{configurationIssue}</p>{/if}
      {#if parentSettingsLink}
        <a class="primary-button" href={parentSettingsLink}>
          {copy.settingsButton}
        </a>
      {:else}
        <p class="config-fallback">
          {copy.settingsFallback}
        </p>
      {/if}
    </div>
  {:else if phase === "list" && plan}
    <div class="training-tabs" role="tablist" aria-label={copy.tabsAria}>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "new"}
        class:active={mode === "new"}
        onclick={() => (mode = "new")}
      >
        {copy.newTab}
        <span>{plan.todayNewCount}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "review"}
        class:active={mode === "review"}
        onclick={() => (mode = "review")}
      >
        {copy.reviewTab}
        <span>{pagesByStatus.active.total + pagesByStatus.mastered.total}</span>
      </button>
    </div>

    <div class="training-panel">
      {#if mode === "new"}
        <div class="panel-toolbar">
          <div>
            <h2>{copy.newHeading}</h2>
            <p>按计划完成本批次，刷新后不会追加。</p>
          </div>
          <button
            class="primary-button compact-action"
            type="button"
            disabled={busy || plan.todayNewCount === 0}
            onclick={() => startDictation("new")}
          >
            开始听写
          </button>
        </div>
        {#if visibleTodayWords.length}
          <div class="word-grid">
            {#each visibleTodayWords as item}
              <article class="word-chip">
                <span class="word-kind">{kindLabel(item)}</span>
                <strong>{item.term}</strong>
                <span>{item.pinyin || item.phonetic || copy.pinyinFallback}</span>
                <button
                  class="speak-button"
                  type="button"
                  aria-label={`朗读 ${item.term}`}
                  onclick={() => speak(item.term)}
                >
                  朗读
                </button>
              </article>
            {/each}
          </div>
        {:else}
          <p class="inline-empty">{copy.newDone}</p>
        {/if}
        <div class="word-pager">
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={todayPage <= 1}
            onclick={() => (todayPage -= 1)}
          >
            上一页
          </button>
          <span>
            第 {todayPage} / {todayPageCount} 页 · 共 {todayWords.length} 个
          </span>
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={todayPage >= todayPageCount}
            onclick={() => (todayPage += 1)}
          >
            下一页
          </button>
        </div>
      {:else}
        <div class="panel-toolbar review-toolbar">
          <div class="status-tabs" role="group" aria-label="掌握状态">
            <button
              type="button"
              class:active={reviewStatus === "active"}
              aria-pressed={reviewStatus === "active"}
              onclick={() => switchReviewStatus("active")}
            >
              未掌握 <span>{pagesByStatus.active.total}</span>
            </button>
            <button
              type="button"
              class:active={reviewStatus === "mastered"}
              aria-pressed={reviewStatus === "mastered"}
              onclick={() => switchReviewStatus("mastered")}
            >
              已掌握 <span>{pagesByStatus.mastered.total}</span>
            </button>
          </div>
          <button
            class="primary-button compact-action"
            type="button"
            disabled={
              busy ||
              pagesByStatus[reviewStatus].total === 0 ||
              (reviewStatus === "active" && plan.activeReviewCount === 0)
            }
            onclick={() => startDictation("review")}
          >
            开始复习
          </button>
        </div>
        {#if currentItems.length}
          <div class="word-grid review-word-grid">
            {#each currentItems as item}
              <article class="word-chip">
                <span class="word-kind">{kindLabel(item)}</span>
                <strong>{item.term}</strong>
                <span>{item.pinyin || item.phonetic || copy.pinyinFallback}</span>
                <button
                  class="speak-button"
                  type="button"
                  aria-label={`朗读 ${item.term}`}
                  onclick={() => speak(item.term)}
                >
                  朗读
                </button>
              </article>
            {/each}
          </div>
        {:else}
          <p class="inline-empty">
            {reviewStatus === "active" ? copy.noReviewActive : copy.noReviewMastered}
          </p>
        {/if}
        <div class="word-pager">
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={busy || currentPageInfo.page <= 1}
            onclick={() => moveReviewPage(-1)}
          >
            上一页
          </button>
          <span>
            第 {currentPageInfo.page} /
            {Math.max(1, Math.ceil(currentPageInfo.total / pageSize))}
            页 · 共 {currentPageInfo.total} 个
          </span>
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={busy || !currentPageInfo.hasNext}
            onclick={() => moveReviewPage(1)}
          >
            下一页
          </button>
        </div>
      {/if}
    </div>
  {:else if (phase === "dictation" && currentGrading) || phase === "grading"}
    <div class="dictation-card">
      <header class="dictation-heading">
        <button
          class="back-button"
          type="button"
          bind:this={returnButton}
          onclick={requestExitDictation}
        >
          返回
        </button>
        <h2>
          {phase === "grading"
            ? "核对批改"
            : dictationSource === "new"
              ? copy.newPhase
              : copy.reviewPhase}
        </h2>
        <strong>
          {activeGradingItems.length
            ? `${gradingIndex + 1} / ${activeGradingItems.length}`
            : "0 / 0"}
        </strong>
      </header>

      {#if phase === "dictation"}
        <div class="playback-controls">
          <div class="playback-mode-group">
            <span class="playback-label">播放模式</span>
            <div class="playback-modes" role="group" aria-label="听写播放模式">
              <button
                type="button"
                class:active={playbackMode === "manual"}
                aria-pressed={playbackMode === "manual"}
                onclick={selectManualPlayback}
              >
                手动播放
              </button>
              <button
                type="button"
                class:active={playbackMode === "auto"}
                aria-pressed={playbackMode === "auto"}
                onclick={startAutoPlayback}
              >
                自动播放
              </button>
            </div>
          </div>
          {#if playbackStatusText}
            <span class="playback-status" aria-live="polite">
              {playbackStatusText}
            </span>
          {/if}
          {#if playbackMode === "auto"}
            <button
              class="pause-playback-button"
              type="button"
              onclick={autoPaused ? resumeAutoPlayback : pauseAutoPlayback}
              disabled={
                flowCompleted ||
                (!autoPaused &&
                  playbackState !== "speaking" &&
                  playbackState !== "waiting")
              }
            >
              {autoPaused ? "继续自动播放" : "暂停自动播放"}
            </button>
          {/if}
        </div>
        {#if playbackNotice}
          <p class="playback-notice" role="alert">{playbackNotice}</p>
        {/if}
        <div class="dictation-prompt">
          <div class="dictation-prompt-word">
            <p>{currentGrading.prompt}</p>
            <button
              class="inline-speak-button"
              type="button"
              onclick={handleReadCurrent}
              disabled={busy}
              aria-label={copy.readButton}
              title={copy.readButton}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9v6h4l5 4V5L8 9H4Z"></path>
                <path d="M16 8.2a5 5 0 0 1 0 7.6M18.6 5.6a8.5 8.5 0 0 1 0 12.8"></path>
              </svg>
            </button>
          </div>
        </div>
        <div class="dictation-nav">
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={gradingIndex === 0}
            onclick={() => moveDictation(-1)}
          >
            上一个
          </button>
          <span>第 {gradingIndex + 1} 个，共 {activeGradingItems.length} 个</span>
          {#if playbackMode === "manual" && gradingIndex === activeGradingItems.length - 1}
            <button
              class="primary-button compact-action"
              type="button"
              disabled={busy}
              onclick={() => startGrading()}
            >
              完成听写
            </button>
          {:else}
            <button
              class="secondary-button compact-action"
              type="button"
              disabled={gradingIndex >= activeGradingItems.length - 1}
              onclick={handleDictationNext}
            >
              下一个
            </button>
          {/if}
        </div>
        <button
          class="secondary-button compact-action early-finish-button"
          type="button"
          onclick={finishDictationEarly}
        >
          提前结束听写
        </button>
      {:else}
        {#if currentGrading}
        <div class="grading-answer" aria-live="polite">
          <div class="grading-answer-word">
            <strong class="dictation-answer">{currentGrading.answer}</strong>
            <button
              class="inline-speak-button"
              type="button"
              onclick={handleReadCurrent}
              disabled={busy}
              aria-label={copy.readButton}
              title={copy.readButton}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9v6h4l5 4V5L8 9H4Z"></path>
                <path d="M16 8.2a5 5 0 0 1 0 7.6M18.6 5.6a8.5 8.5 0 0 1 0 12.8"></path>
              </svg>
            </button>
          </div>
          {#if currentGrading.phonetic || currentGrading.pinyin}
            <small class="grading-detail">
              {currentGrading.phonetic || currentGrading.pinyin}
            </small>
          {/if}
          <small class="grading-detail">{currentGrading.meaning}</small>
        </div>
        {#if playbackNotice}
          <p class="playback-notice" role="alert">{playbackNotice}</p>
        {/if}
        <div class="dictation-marks" aria-label={copy.markAria}>
          <button
            type="button"
            class="mark-correct"
            class:active={currentGrading.correct === true}
            aria-pressed={currentGrading.correct === true}
            onclick={() =>
              markCurrent(currentGrading.correct === true ? null : true)}
          >
            正确
          </button>
          <button
            type="button"
            class="mark-incorrect"
            class:active={currentGrading.correct === false}
            aria-pressed={currentGrading.correct === false}
            onclick={() =>
              markCurrent(currentGrading.correct === false ? null : false)}
          >
            错误
          </button>
        </div>
        <div class="dictation-nav">
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={gradingIndex === 0}
            onclick={() => moveDictation(-1)}
          >
            上一个
          </button>
          <span>已标记 {markedCount} / {activeGradingItems.length}</span>
          <button
            class="secondary-button compact-action"
            type="button"
            disabled={gradingIndex >= activeGradingItems.length - 1}
            onclick={() => moveDictation(1)}
          >
            下一个
          </button>
        </div>
        {:else}
          <div class="grading-empty">
            <strong>还没有可核对的内容</strong>
            <button
              class="secondary-button compact-action"
              type="button"
              onclick={continueDictation}
            >
              继续听写
            </button>
          </div>
        {/if}
        <div class="dictation-submit">
          <button
            class="primary-button"
            type="button"
            disabled={busy}
            onclick={submitDictation}
          >
            {busy ? "提交中…" : "提交听写结果"}
          </button>
        </div>
      {/if}
    </div>
    {#if showUnfinishedSubmitConfirm}
      <div class="exit-backdrop">
        <div
          class="exit-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unfinished-submit-title"
          tabindex="-1"
          onkeydown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              cancelUnfinishedSubmit();
            }
          }}
        >
          <h2 id="unfinished-submit-title">还未听写完成，是否继续提交</h2>
          <p>继续后只提交已明确标记的项目。</p>
          <div class="exit-actions">
            <button
              class="secondary-button"
              type="button"
              bind:this={cancelUnfinishedSubmitButton}
              onclick={cancelUnfinishedSubmit}
            >
              取消
            </button>
            <button
              class="primary-button"
              type="button"
              onclick={confirmUnfinishedSubmit}
            >
              继续提交
            </button>
          </div>
        </div>
      </div>
    {/if}
    {#if showExitConfirm}
      <div class="exit-backdrop">
        <div
          class="exit-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-dictation-title"
          tabindex="-1"
          onkeydown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              cancelExitDictation();
            }
          }}
        >
          <h2 id="exit-dictation-title">退出听写？</h2>
          <p>退出后，当前未提交的听写标记不会保存。</p>
          <div class="exit-actions">
            <button
              class="secondary-button"
              type="button"
              bind:this={continueExitButton}
              onclick={cancelExitDictation}
            >
              继续听写
            </button>
            <button
              class="primary-button"
              type="button"
              onclick={confirmExitDictation}
            >
              退出听写
            </button>
          </div>
        </div>
      </div>
    {/if}
  {:else if phase === "result"}
    <div class="training-message result-message">
      <span class="message-mark success" aria-hidden="true">✓</span>
      <h2>本批次已完成</h2>
      <p>{resultMessage}</p>
      <button class="primary-button" type="button" onclick={returnToList}>
        {copy.returnButton}
      </button>
    </div>
  {/if}

  {#if actionMessage}
    <p class="training-action-message" role="status">{actionMessage}</p>
  {/if}
</section>

<style>
  .dictation-page {
    --subject-ink: var(--chinese-ink);
    --subject-pale: var(--chinese-pale);
    display: flex;
    width: min(100%, 1040px);
    height: calc(100dvh - 112px);
    min-height: 540px;
    flex-direction: column;
    gap: 14px;
    overflow: hidden;
    margin: 0 auto;
  }

  .dictation-page.english-page {
    --subject-ink: var(--english-ink);
    --subject-pale: var(--english-pale);
  }

  .training-heading {
    display: flex;
    flex: none;
    align-items: end;
    justify-content: space-between;
    gap: 24px;
  }

  .training-heading h1 {
    display: inline-flex;
    align-items: baseline;
    gap: 9px;
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.9rem, 3.6vw, 2.9rem);
    font-weight: 600;
    letter-spacing: -0.035em;
    line-height: 1.15;
    white-space: nowrap;
  }

  .subject-name {
    color: var(--subject-ink);
    font-weight: 650;
  }

  .title-separator {
    color: var(--subject-ink);
    font-weight: 400;
  }

  .plan-summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    color: var(--ink-soft);
    font-size: 0.82rem;
  }

  .plan-summary strong,
  .plan-summary span {
    padding: 5px 9px;
    border-radius: 8px;
    background: var(--paper-deep);
  }

  .plan-summary strong {
    color: var(--subject-ink);
  }

  .training-tabs {
    display: grid;
    flex: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--paper-deep);
  }

  .training-tabs button,
  .status-tabs button {
    min-height: 42px;
    border: 0;
    border-radius: 8px;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
    font-weight: 700;
  }

  .training-tabs button.active,
  .status-tabs button.active {
    color: var(--ink);
    background: #ffffff;
    box-shadow: 0 2px 8px rgba(61, 57, 45, 0.06);
  }

  .training-tabs span,
  .status-tabs span {
    margin-left: 5px;
    color: var(--subject-ink);
  }

  .training-panel,
  .dictation-card,
  .training-message {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--card);
    box-shadow: var(--shadow);
  }

  .panel-toolbar {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 12px;
  }

  .panel-toolbar h2 {
    margin: 0;
    font-size: 1.16rem;
  }

  .panel-toolbar p {
    margin: 2px 0 0;
    color: var(--ink-soft);
    font-size: 0.82rem;
  }

  .status-tabs {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: 9px;
    background: var(--subject-pale);
  }

  .status-tabs button {
    min-height: 38px;
    padding: 0 12px;
  }

  .compact-action {
    min-height: 42px;
    padding: 0 15px;
    font-size: 0.88rem;
  }

  .word-grid {
    display: grid;
    min-height: 0;
    flex: 1;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: start;
    gap: 8px;
    overflow: hidden;
  }

  .word-chip {
    position: relative;
    display: grid;
    min-height: 62px;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-rows: auto auto;
    align-items: center;
    gap: 2px 10px;
    padding: 9px 11px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: rgba(255, 253, 247, 0.8);
  }

  .word-chip strong {
    grid-column: 2;
    grid-row: 1;
    overflow: hidden;
    font-size: 1.14rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .word-chip > span:not(.word-kind) {
    grid-column: 2;
    overflow: hidden;
    color: var(--ink-soft);
    font-size: 0.8rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .word-kind {
    display: grid;
    grid-row: 1 / span 2;
    min-width: 34px;
    min-height: 34px;
    place-items: center;
    border-radius: 8px;
    color: #657b94;
    background: var(--subject-pale);
    font-size: 0.74rem;
    font-weight: 800;
  }

  .speak-button {
    grid-column: 3;
    grid-row: 1 / span 2;
    min-width: 38px;
    min-height: 38px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
    font-size: 0.72rem;
  }

  .word-pager,
  .dictation-nav {
    display: grid;
    flex: none;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 12px;
    padding-top: 10px;
  }

  .word-pager span,
  .dictation-nav span {
    color: var(--ink-soft);
    font-size: 0.78rem;
    text-align: center;
  }

  .inline-empty {
    display: grid;
    flex: 1;
    place-items: center;
    margin: 0;
    color: var(--ink-soft);
  }

  .dictation-card {
    justify-content: center;
    gap: 14px;
    overflow-y: auto;
  }

  .dictation-heading {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
  }

  .dictation-heading h2 {
    margin: 0;
    font-size: clamp(1.35rem, 2.2vw, 1.8rem);
    font-weight: 650;
    letter-spacing: -0.025em;
    line-height: 1.2;
    text-align: center;
  }

  .dictation-heading > strong {
    color: var(--ink-soft);
    font-size: 0.9rem;
  }

  .back-button {
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink);
    background: #ffffff;
    cursor: pointer;
    font-size: 0.8rem;
    font-weight: 700;
  }

  .playback-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px;
  }

  .playback-mode-group {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 8px;
  }

  .playback-label {
    flex: none;
    color: var(--ink-soft);
    font-size: 0.76rem;
    font-weight: 700;
  }

  .playback-modes {
    display: flex;
    min-width: 0;
    gap: 3px;
    padding: 3px;
    border-radius: 9px;
    background: var(--subject-pale);
  }

  .playback-modes button,
  .pause-playback-button {
    min-height: 36px;
    padding: 0 12px;
    border: 1px solid transparent;
    border-radius: 7px;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 750;
  }

  .playback-modes button.active {
    color: var(--ink);
    background: #ffffff;
    box-shadow: 0 1px 5px rgba(61, 57, 45, 0.08);
  }

  .pause-playback-button {
    border-color: var(--line);
    color: var(--ink);
    background: #ffffff;
  }

  .playback-modes button:disabled,
  .pause-playback-button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .playback-status {
    justify-self: end;
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
    text-align: right;
  }

  .playback-notice {
    margin: 0;
    padding: 7px 10px;
    border-radius: 8px;
    color: #a9702a;
    background: #fff4e6;
    font-size: 0.76rem;
    text-align: center;
  }

  .dictation-prompt {
    display: grid;
    min-height: 190px;
    place-items: center;
    align-content: center;
    gap: 8px;
    padding: 24px;
    border-radius: var(--radius-md);
    background: var(--subject-pale);
    text-align: center;
  }

  .dictation-prompt p {
    margin: 0;
    font-size: clamp(2rem, 6vw, 4rem);
    letter-spacing: 0.04em;
  }

  .dictation-prompt-word {
    display: inline-flex;
    max-width: 100%;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .dictation-answer {
    font-size: 1.8rem;
  }

  .grading-answer {
    display: grid;
    min-height: 150px;
    place-items: center;
    align-content: center;
    gap: 6px;
    padding: 20px;
    border-radius: var(--radius-md);
    background: var(--subject-pale);
    text-align: center;
  }

  .grading-empty {
    display: grid;
    min-height: 150px;
    place-items: center;
    align-content: center;
    gap: 12px;
    padding: 20px;
    border: 1px dashed var(--line-strong);
    border-radius: var(--radius-md);
    color: var(--ink-soft);
    background: #fffdf9;
    text-align: center;
  }

  .grading-answer-word {
    display: inline-flex;
    max-width: 100%;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .inline-speak-button {
    display: grid;
    width: 32px;
    height: 32px;
    flex: none;
    place-items: center;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 999px;
    color: var(--subject-ink);
    background: #ffffff;
    cursor: pointer;
  }

  .inline-speak-button svg {
    width: 17px;
    height: 17px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .inline-speak-button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .grading-detail {
    color: var(--ink-soft);
    font-size: 0.82rem;
  }

  .early-finish-button {
    align-self: center;
  }

  .dictation-marks {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .dictation-marks button {
    min-height: 44px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink-soft);
    background: #ffffff;
    cursor: pointer;
    font-weight: 800;
  }

  .dictation-marks .mark-correct.active {
    border-color: var(--success);
    color: var(--success);
    background: var(--success-pale);
  }

  .dictation-marks .mark-incorrect.active {
    border-color: var(--error);
    color: var(--error);
    background: #fdeeeb;
  }

  .dictation-submit {
    display: flex;
    justify-content: flex-end;
  }

  .exit-backdrop {
    position: fixed;
    z-index: 80;
    display: grid;
    inset: 0;
    place-items: center;
    padding: 20px;
    background: rgba(61, 57, 45, 0.32);
  }

  .exit-dialog {
    width: min(100%, 430px);
    padding: 22px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: #ffffff;
    box-shadow: 0 18px 55px rgba(61, 57, 45, 0.2);
  }

  .exit-dialog h2 {
    margin: 0;
    font-size: 1.35rem;
  }

  .exit-dialog p {
    margin: 10px 0 20px;
    color: var(--ink-soft);
    line-height: 1.6;
  }

  .exit-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .training-message {
    align-items: center;
    justify-content: center;
    text-align: center;
  }

  .training-message h2 {
    margin: 10px 0 0;
  }

  .training-message p {
    max-width: 520px;
    margin: 8px 0 18px;
    color: var(--ink-soft);
  }

  .message-mark {
    display: grid;
    width: 42px;
    height: 42px;
    place-items: center;
    border-radius: 50%;
    color: #a9702a;
    background: #fff4e6;
    font-weight: 900;
  }

  .message-mark.success {
    color: var(--success);
    background: var(--success-pale);
  }

  .config-fallback {
    margin-bottom: 0 !important;
  }

  .training-action-message {
    flex: none;
    margin: 0;
    padding: 8px 12px;
    border-radius: 8px;
    color: #a9702a;
    background: #fff4e6;
    font-size: 0.82rem;
    text-align: center;
  }

  :global(.site-shell.is-chinese main),
  :global(.site-shell.is-english main) {
    padding: 20px 0 8px;
  }

  :global(.site-shell.is-chinese .site-footer),
  :global(.site-shell.is-english .site-footer) {
    display: none;
  }

  @media (max-width: 900px) {
    .dictation-page {
      height: calc(100dvh - 104px);
    }

    .word-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 620px) {
    .dictation-page {
      height: calc(100dvh - 184px);
      min-height: 0;
      gap: 10px;
    }

    :global(.site-shell.is-chinese main),
    :global(.site-shell.is-english main) {
      padding: 14px 0 84px;
    }

    .training-heading {
      align-items: start;
      flex-wrap: wrap;
      gap: 10px;
    }

    .training-heading h1 {
      gap: 6px;
      font-size: 1.72rem;
    }

    .plan-summary {
      width: 100%;
      max-width: none;
      justify-content: flex-start;
      gap: 4px;
      font-size: 0.7rem;
    }

    .plan-summary strong {
      max-width: 100%;
      overflow: hidden;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .training-tabs button,
    .status-tabs button {
      min-height: 40px;
      font-size: 0.8rem;
    }

    .training-panel,
    .dictation-card,
    .training-message {
      padding: 12px;
    }

    .panel-toolbar {
      align-items: start;
      gap: 8px;
    }

    .panel-toolbar h2 {
      font-size: 1rem;
    }

    .panel-toolbar p {
      display: none;
    }

    .compact-action {
      min-height: 40px;
      padding: 0 10px;
      font-size: 0.78rem;
    }

    .word-grid {
      gap: 6px;
    }

    .word-chip {
      min-height: 56px;
      grid-template-columns: 30px minmax(0, 1fr) auto;
      padding: 7px 8px;
    }

    .word-chip strong {
      grid-column: 2;
      grid-row: 1;
      font-size: 1rem;
    }

    .word-kind {
      display: grid;
      grid-column: 1;
      grid-row: 1 / span 2;
      min-width: 28px;
      min-height: 28px;
      padding: 0 3px;
      font-size: 0.66rem;
    }

    .word-chip > span:not(.word-kind) {
      grid-column: 2;
      grid-row: 2;
    }

    .speak-button {
      grid-column: 3;
      grid-row: 1 / span 2;
      min-width: 34px;
      min-height: 34px;
    }

    .word-pager,
    .dictation-nav {
      gap: 6px;
    }

    .word-pager span,
    .dictation-nav span {
      font-size: 0.68rem;
    }

    .dictation-prompt {
      min-height: 158px;
      padding: 16px;
    }

    .dictation-heading {
      gap: 8px;
    }

    .dictation-heading h2 {
      font-size: 1.2rem;
    }

    .back-button {
      min-height: 34px;
      padding: 0 9px;
    }

    .playback-controls {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .playback-mode-group {
      grid-column: 1 / -1;
      justify-content: space-between;
    }

    .pause-playback-button {
      padding: 0 8px;
    }

    .dictation-prompt p {
      font-size: clamp(1.7rem, 10vw, 2.8rem);
    }
  }

  @media (max-height: 780px) {
    .dictation-card {
      justify-content: safe center;
      gap: 8px;
      padding: 12px 16px;
    }

    .dictation-prompt {
      min-height: 120px;
      padding: 12px;
    }

    .dictation-prompt p {
      font-size: clamp(1.8rem, 4.5vw, 2.8rem);
    }
  }
</style>

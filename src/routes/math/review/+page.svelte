<script lang="ts">
  import { onMount, tick } from "svelte";
  import { goto } from "$app/navigation";
  import { api } from "../../../lib/api";

  interface Attachment {
    id: number;
    mimeType: string;
    displayUrl: string;
  }

  interface MistakePart {
    id: number;
    label?: string;
    prompt?: string;
    studentAnswer?: string;
  }

  interface ReviewQuestion {
    id: number;
    question: string;
    knowledgePoint?: string;
    status: string;
    dueAt?: string | null;
    reviewSessionId?: string;
    parts: MistakePart[];
    attachments?: Attachment[];
  }

  interface ReviewQueue {
    items: ReviewQuestion[];
    count: number;
  }

  interface HintResult {
    level: number;
    title: string;
    content: string;
    guidingQuestions?: string[];
  }

  interface FollowUpResult {
    title: string;
    content: string;
    suggestedNextStep?: string;
  }

  interface AttemptResult {
    correct: boolean;
    outcome: "correct" | "partial" | "incorrect";
    feedback?: string;
    answer?: string;
    analysis?: string;
    methodSteps?: string[];
    commonErrors?: string[];
    correctPartCount?: number;
    totalPartCount?: number;
    partResults?: Array<{
      partNo: number;
      label?: string;
      outcome: string;
      acceptedAnswers?: string[];
    }>;
  }

  let loading = $state(true);
  let busy = $state(false);
  let loadError = $state("");
  let queue = $state<ReviewQuestion[]>([]);
  let index = $state(0);
  let question = $state<ReviewQuestion | null>(null);
  let answers = $state<Record<number, string>>({});
  let answer = $state("");
  let hints = $state<HintResult[]>([]);
  let followUpText = $state("");
  let followUps = $state<FollowUpResult[]>([]);
  let result = $state<AttemptResult | null>(null);
  let fullscreen = $state(false);

  let canSubmit = $derived(
    Boolean(
      question &&
        (question.parts.length
          ? question.parts.every((part) => answers[part.id]?.trim())
          : answer.trim())
    )
  );
  let hintLevel = $derived(hints.at(-1)?.level || 0);

  function idempotencyKey(prefix: string) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  async function loadQueue() {
    loading = true;
    loadError = "";
    try {
      const data = await api<ReviewQueue>("/review/queue?subject=math&limit=20");
      queue = data.items;
      index = 0;
      question = null;
      if (queue.length) await selectQuestion(0);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "复习队列加载失败。";
    } finally {
      loading = false;
    }
  }

  async function selectQuestion(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= queue.length) return;
    busy = true;
    loadError = "";
    try {
      const id = queue[nextIndex].id;
      const detail = await api<ReviewQuestion>(`/review/${id}`);
      index = nextIndex;
      question = detail;
      answers = {};
      answer = "";
      hints = [];
      followUps = [];
      followUpText = "";
      result = null;
      await tick();
    } catch (error) {
      loadError = error instanceof Error ? error.message : "题目加载失败。";
    } finally {
      busy = false;
    }
  }

  async function getHint() {
    if (!question || busy || hintLevel >= 4) return;
    busy = true;
    loadError = "";
    try {
      const nextLevel = hintLevel + 1;
      const hint = await api<HintResult>(`/review/${question.id}/hints`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey("hint") },
        body: JSON.stringify({ level: nextLevel })
      });
      hints = [...hints, hint];
    } catch (error) {
      loadError = error instanceof Error ? error.message : "提示加载失败。";
    } finally {
      busy = false;
    }
  }

  async function askFollowUp() {
    if (!question || !followUpText.trim() || busy) return;
    busy = true;
    loadError = "";
    try {
      const response = await api<FollowUpResult>(
        `/review/${question.id}/follow-up`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey("follow-up") },
          body: JSON.stringify({
            question: followUpText.trim(),
            hintLevel: Math.max(1, hintLevel)
          })
        }
      );
      followUps = [...followUps, response];
      followUpText = "";
    } catch (error) {
      loadError = error instanceof Error ? error.message : "追问失败。";
    } finally {
      busy = false;
    }
  }

  async function submitAttempt() {
    if (!question || !canSubmit || busy) return;
    busy = true;
    loadError = "";
    try {
      const payload = question.parts.length
        ? {
            answers: question.parts.map((part) => ({
              partId: part.id,
              value: answers[part.id]?.trim() || ""
            })),
            independent: hintLevel === 0,
            hintLevel
          }
        : {
            answer: answer.trim(),
            independent: hintLevel === 0,
            hintLevel
          };
      result = await api<AttemptResult>(
        `/mistakes/${question.id}/attempts`,
        {
          method: "POST",
          headers: question.reviewSessionId
            ? { "X-Review-Session": question.reviewSessionId }
            : {},
          body: JSON.stringify(payload)
        }
      );
    } catch (error) {
      loadError = error instanceof Error ? error.message : "提交失败。";
    } finally {
      busy = false;
    }
  }

  async function nextQuestion() {
    if (index < queue.length - 1) {
      await selectQuestion(index + 1);
      return;
    }
    await loadQueue();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
      applyFullscreenLayout(Boolean(document.fullscreenElement));
    } catch {
      applyFullscreenLayout(false);
    }
  }

  function applyFullscreenLayout(active: boolean) {
    fullscreen = active;
    document.documentElement.classList.toggle(
      "math-review-fullscreen",
      active
    );
  }

  async function leaveReview() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Continue navigation even if the browser has already left fullscreen.
      }
    }
    applyFullscreenLayout(false);
    await goto("/math");
  }

  onMount(() => {
    const updateFullscreen = () => {
      applyFullscreenLayout(Boolean(document.fullscreenElement));
    };
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !fullscreen) return;
      event.preventDefault();
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        applyFullscreenLayout(false);
      }
    };
    document.addEventListener("fullscreenchange", updateFullscreen);
    window.addEventListener("keydown", exitOnEscape);
    void loadQueue();
    return () => {
      document.removeEventListener("fullscreenchange", updateFullscreen);
      window.removeEventListener("keydown", exitOnEscape);
      document.documentElement.classList.remove("math-review-fullscreen");
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  });
</script>

<svelte:head>
  <title>数学复习 · 学习中心</title>
</svelte:head>

<section
  class="review-page"
  class:is-fullscreen={fullscreen}
  aria-labelledby="review-title"
>
  <header class="review-heading">
    <button class="back-link" type="button" onclick={leaveReview}>返回</button>
    <h1 id="review-title">数学 · 今日复习</h1>
    <button class="secondary-button compact" type="button" onclick={toggleFullscreen}>
      {fullscreen ? "退出全屏" : "全屏"}
    </button>
  </header>

  {#if loading}
    <div class="review-state" role="status">正在加载今日复习…</div>
  {:else if !queue.length}
    <div class="review-state">
      <p>今天没有到期错题</p>
    </div>
  {:else if question}
    <div class="review-shell">
      <div class="review-progress">
        <button
          class="secondary-button compact"
          type="button"
          disabled={busy || index === 0}
          onclick={() => selectQuestion(index - 1)}
        >上一题</button>
        <span>{index + 1} / {queue.length}</span>
        <button
          class="secondary-button compact"
          type="button"
          disabled={busy || (!result && index >= queue.length - 1)}
          onclick={result ? nextQuestion : () => selectQuestion(index + 1)}
        >{result ? "下一题" : "下一题"}</button>
      </div>

      <article class="question-panel">
        <h2 class="question-title">
          <span class="question-category">
            [{question.knowledgePoint || "未分类"}]
          </span>
          <span class="question-title-text">
            {question.question || "图片题"}
          </span>
        </h2>
        {#if question.attachments?.length}
          <div class="attachment-list">
            {#each question.attachments as attachment}
              <img src={attachment.displayUrl} alt="题目附件" />
            {/each}
          </div>
        {/if}

        {#if result}
          <section class:correct={result.correct} class="result-panel" aria-live="polite">
            <strong>{result.correct ? "答对了" : result.outcome === "partial" ? "部分正确" : "还需订正"}</strong>
            {#if result.correct}
              <p>{result.feedback || ""}</p>
            {:else if result.outcome === "partial"}
              <p>本次 {result.correctPartCount || 0} / {result.totalPartCount || question.parts.length} 个小问正确</p>
            {:else}
              <p>本次作答未通过</p>
            {/if}
            {#if result.correct && result.answer}
              <p class="answer-line"><b>答案</b>{result.answer}</p>
            {/if}
            {#if result.correct && result.analysis}
              <p class="analysis-line">{result.analysis}</p>
            {/if}
            {#if result.correct && result.methodSteps?.length}
              <ol>
                {#each result.methodSteps as step}
                  <li>{step}</li>
                {/each}
              </ol>
            {/if}
            {#if !result.correct}
              <button
                class="secondary-button compact retry-button"
                type="button"
                onclick={() => (result = null)}
              >重试</button>
            {/if}
          </section>
        {:else}
          <div class="answer-area">
            {#if question.parts.length}
              {#each question.parts as part, partIndex}
                <label>
                  <span>{part.label || `第 ${partIndex + 1} 小问`}{part.prompt ? ` · ${part.prompt}` : ""}</span>
                  <textarea bind:value={answers[part.id]} rows="3"></textarea>
                </label>
              {/each}
            {:else}
              <label>
                <span>你的答案</span>
                <textarea bind:value={answer} rows="5"></textarea>
              </label>
            {/if}
          </div>

          {#if hints.length}
            <div class="hint-list" aria-live="polite">
              {#each hints as hint}
                <section>
                  <strong>{hint.title}</strong>
                  <p>{hint.content}</p>
                  {#if hint.guidingQuestions?.length}
                    <ul>
                      {#each hint.guidingQuestions as guiding}
                        <li>{guiding}</li>
                      {/each}
                    </ul>
                  {/if}
                </section>
              {/each}
            </div>
          {/if}

          {#if followUps.length}
            <div class="follow-up-list" aria-live="polite">
              {#each followUps as item}
                <section>
                  <strong>{item.title}</strong>
                  <p>{item.content}</p>
                </section>
              {/each}
            </div>
          {/if}

          <div class="study-tools">
            <button
              class="secondary-button"
              type="button"
              disabled={busy || hintLevel >= 4}
              onclick={getHint}
            >{hintLevel ? "下一层提示" : "给我提示"}</button>
            <div class="follow-up-box">
              <input
                type="text"
                bind:value={followUpText}
                placeholder="继续追问"
                aria-label="继续追问"
              />
              <button
                class="secondary-button"
                type="button"
                disabled={busy || !followUpText.trim()}
                onclick={askFollowUp}
              >追问</button>
            </div>
          </div>

          <button
            class="primary-button submit-button"
            type="button"
            disabled={busy || !canSubmit}
            onclick={submitAttempt}
          >{busy ? "提交中…" : "提交答案"}</button>
        {/if}
      </article>
    </div>
  {/if}

  {#if loadError}
    <p class="review-error" role="alert">{loadError}</p>
  {/if}
</section>

<style>
  .review-page {
    display: flex;
    width: min(100%, 980px);
    height: calc(100dvh - 154px);
    min-height: 520px;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
    margin: 0 auto;
  }

  .review-page.is-fullscreen {
    width: 100vw;
    max-width: none;
    height: 100dvh;
    min-height: 0;
    gap: 12px;
    margin: 0;
    padding: 14px;
    background: var(--paper);
  }

  .review-page.is-fullscreen .review-shell,
  .review-page.is-fullscreen .review-state {
    border-radius: var(--radius-md);
  }

  :global(html.math-review-fullscreen .site-shell) {
    width: 100%;
    max-width: none;
    min-height: 100dvh;
  }

  :global(html.math-review-fullscreen .site-shell.is-math main) {
    height: 100dvh;
    padding: 0;
    overflow: hidden;
  }

  :global(html.math-review-fullscreen .topbar),
  :global(html.math-review-fullscreen .mobile-nav),
  :global(html.math-review-fullscreen .site-footer) {
    display: none !important;
  }

  .review-heading {
    display: grid;
    flex: none;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 12px;
  }

  .review-heading h1 {
    margin: 0;
    font-size: clamp(1.65rem, 3vw, 2.45rem);
    font-weight: 550;
    text-align: center;
  }

  .back-link {
    display: inline-flex;
    min-height: 38px;
    align-items: center;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink);
    background: var(--card);
    cursor: pointer;
  }

  .compact {
    min-height: 38px;
    padding: 0 12px;
    font-size: 0.8rem;
  }

  .review-state,
  .review-shell {
    min-height: 0;
    flex: 1;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--card);
    box-shadow: var(--shadow);
  }

  .review-state {
    display: grid;
    place-items: center;
    align-content: center;
    gap: 12px;
    color: var(--ink-soft);
  }

  .review-shell {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    overflow: hidden;
  }

  .review-progress {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--line);
  }

  .review-progress span {
    color: var(--ink-soft);
    text-align: center;
  }

  .question-panel {
    overflow-y: auto;
    padding: 20px;
  }

  .question-panel h2 {
    margin: 0 0 16px;
    font-size: clamp(1.2rem, 2.1vw, 1.65rem);
    font-weight: 600;
    line-height: 1.7;
    overflow-wrap: anywhere;
    white-space: normal;
  }

  .question-category {
    margin-right: 0.32em;
    color: #567797;
    font-size: 0.72em;
    font-weight: 800;
    white-space: normal;
  }

  .question-title-text {
    white-space: pre-line;
  }

  .attachment-list {
    display: grid;
    gap: 10px;
    margin-bottom: 14px;
  }

  .attachment-list img {
    width: 100%;
    max-height: 330px;
    object-fit: contain;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
  }

  .answer-area {
    display: grid;
    gap: 10px;
  }

  .answer-area label {
    display: grid;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.82rem;
  }

  .answer-area textarea {
    width: 100%;
    resize: vertical;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink);
    background: #fffdf7;
  }

  .hint-list,
  .follow-up-list {
    display: grid;
    gap: 8px;
    margin-top: 12px;
  }

  .hint-list section,
  .follow-up-list section {
    padding: 11px 12px;
    border-left: 3px solid var(--math);
    border-radius: 0 8px 8px 0;
    background: var(--math-pale);
  }

  .hint-list p,
  .follow-up-list p {
    margin: 4px 0 0;
    white-space: pre-line;
  }

  .hint-list ul {
    margin: 6px 0 0;
    padding-left: 20px;
  }

  .study-tools {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 14px;
  }

  .follow-up-box {
    display: grid;
    min-width: 0;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
  }

  .follow-up-box input {
    min-width: 0;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fffdf7;
  }

  .submit-button {
    width: 100%;
    margin-top: 14px;
  }

  .result-panel {
    display: grid;
    gap: 8px;
    margin-top: 10px;
    padding: 16px;
    border: 1px solid #ecd4cf;
    border-radius: 9px;
    background: #fff5f1;
  }

  .result-panel.correct {
    border-color: #cde2d2;
    background: var(--success-pale);
  }

  .result-panel > strong {
    color: var(--math);
    font-size: 1.05rem;
  }

  .result-panel p,
  .result-panel ol {
    margin: 0;
  }

  .answer-line {
    display: grid;
    gap: 2px;
  }

  .analysis-line {
    white-space: pre-line;
  }

  .retry-button {
    justify-self: start;
  }

  .review-error {
    margin: 0;
    color: var(--error);
    text-align: center;
  }

  @media (max-width: 620px) {
    .review-page {
      height: calc(100dvh - 174px);
      min-height: 0;
    }

    .review-page.is-fullscreen {
      height: 100dvh;
      padding: 10px;
    }

    .review-heading h1 {
      font-size: 1.2rem;
    }

    .question-panel {
      padding: 14px;
    }

    .question-category {
      font-size: 0.66em;
    }

    .study-tools {
      align-items: stretch;
      flex-direction: column;
    }
  }
</style>

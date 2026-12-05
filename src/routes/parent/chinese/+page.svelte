<script lang="ts">
  import { onMount } from "svelte";
  import {
    bookMeta,
    getSubjectTextbooks,
    getSubjectTrainingPlan,
    getVocabSettings,
    saveSubjectTrainingPlan,
    saveVocabTextbook,
    type SubjectTrainingPlan
  } from "../../../lib/parent-settings";
  import type {
    VocabularyBook,
    VocabularyBooksResponse,
    VocabularySettings
  } from "../../../lib/english-settings";

  type Tab = "textbook" | "plan";

  let tab = $state<Tab>("textbook");
  let loading = $state(true);
  let loadError = $state("");
  let booksResponse = $state<VocabularyBooksResponse | null>(null);
  let settings = $state<VocabularySettings | null>(null);
  let currentId = $state<number | null>(null);
  let selectedId = $state<number | null>(null);
  let savingTextbook = $state(false);
  let textbookFeedback = $state("");

  let plan = $state<SubjectTrainingPlan | null>(null);
  let planLoading = $state(false);
  let planError = $state("");
  let planDays = $state("");
  let savingPlan = $state(false);
  let planFeedback = $state("");

  let textbooks = $derived(booksResponse?.textbooks ?? []);
  let currentBook = $derived(
    textbooks.find((book) => book.id === currentId) ?? null
  );
  let selectedDiffers = $derived(
    selectedId != null && selectedId !== currentId
  );

  function errorText(cause: unknown, fallback: string) {
    const error = cause as { status?: number; message?: string };
    if (error.status === 404) return "教材不存在或已被移除";
    if (error.status === 400) return error.message || "填写内容不符合要求";
    return fallback;
  }

  function readTabFromUrl(): Tab {
    const value = new URLSearchParams(window.location.search).get("tab");
    return value === "plan" ? "plan" : "textbook";
  }

  function setTab(next: Tab) {
    if (tab === next) return;
    tab = next;
    const url = new URL(window.location.href);
    if (next === "textbook") url.searchParams.delete("tab");
    else url.searchParams.set("tab", "plan");
    window.history.replaceState({}, "", url);
    if (next === "plan") void loadPlan();
  }

  async function loadBooks() {
    loading = true;
    loadError = "";
    textbookFeedback = "";
    try {
      const [books, storedSettings] = await Promise.all([
        getSubjectTextbooks("chinese"),
        getVocabSettings()
      ]);
      booksResponse = books;
      settings = storedSettings;
      const id =
        storedSettings.textbooks?.chinese ?? books.currentTextbookId ?? null;
      currentId = id;
      selectedId = id;
      planFeedback = "";
    } catch (cause) {
      loadError = errorText(cause, "语文教材读取失败，请重试");
    } finally {
      loading = false;
    }
  }

  async function loadPlan() {
    if (currentId == null) {
      plan = null;
      planError = "";
      return;
    }
    planLoading = true;
    planError = "";
    planFeedback = "";
    try {
      const data = await getSubjectTrainingPlan("chinese", currentId);
      plan = data;
      planDays = String(data.durationDays ?? data.recommendedDays ?? "");
    } catch (cause) {
      plan = null;
      planError = errorText(cause, "学习计划读取失败，请重试");
    } finally {
      planLoading = false;
    }
  }

  async function saveTextbookChoice() {
    if (savingTextbook || selectedId == null || !selectedDiffers) return;
    savingTextbook = true;
    textbookFeedback = "";
    try {
      await saveVocabTextbook("chinese", selectedId);
      const stored = await getVocabSettings();
      settings = stored;
      currentId = stored.textbooks?.chinese ?? selectedId;
      await loadBooks();
      await loadPlan();
      textbookFeedback = "教材已保存";
    } catch (cause) {
      textbookFeedback = errorText(cause, "教材保存失败，请稍后重试");
    } finally {
      savingTextbook = false;
    }
  }

  async function savePlan() {
    if (savingPlan || currentId == null) return;
    const days = Number(planDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      planError = "完成天数需为 1～3650 的整数";
      return;
    }
    savingPlan = true;
    planError = "";
    planFeedback = "";
    try {
      await saveSubjectTrainingPlan("chinese", currentId, days);
      await loadPlan();
      planFeedback = "计划已保存";
    } catch (cause) {
      planError = errorText(cause, "计划保存失败，请稍后重试");
    } finally {
      savingPlan = false;
    }
  }

  onMount(() => {
    tab = readTabFromUrl();
    void loadBooks().then(() => {
      if (tab === "plan") void loadPlan();
    });
  });
</script>

<svelte:head>
  <title>语文设置 · 家长中心</title>
</svelte:head>

<section class="settings-page" aria-labelledby="chinese-title">
  <header class="settings-heading">
    <a class="back-link" href="/parent">返回家长中心</a>
    <h1 id="chinese-title">语文设置</h1>
  </header>

  <div class="settings-tabs" role="tablist" aria-label="语文设置分类">
    <button
      type="button"
      role="tab"
      aria-selected={tab === "textbook"}
      class:active={tab === "textbook"}
      onclick={() => setTab("textbook")}
    >字词教材</button>
    <button
      type="button"
      role="tab"
      aria-selected={tab === "plan"}
      class:active={tab === "plan"}
      onclick={() => setTab("plan")}
    >学习计划</button>
  </div>

  {#if loading}
    <div class="page-state" role="status">正在读取语文设置…</div>
  {:else if loadError}
    <div class="page-state">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={loadBooks}>重新读取</button>
    </div>
  {:else}
    {#if tab === "textbook"}
      <section class="paper-panel" aria-labelledby="textbook-title">
        <header class="panel-heading">
          <div>
            <span class="panel-kicker">字词训练</span>
            <h2 id="textbook-title">字词教材</h2>
          </div>
          {#if booksResponse?.isDefault}
            <span class="status-pill">系统默认教材</span>
          {/if}
        </header>

        {#if currentBook}
          <div class="current-book">
            <span class="current-label">当前教材</span>
            <strong>{currentBook.name}</strong>
            <span class="current-meta">{bookMeta(currentBook)}</span>
          </div>
        {:else}
          <div class="inline-state">暂无当前语文教材</div>
        {/if}

        {#if textbooks.length === 0}
          <div class="inline-state">当前没有可选的语文教材</div>
        {:else}
          <fieldset class="book-options">
            <legend>可选语文教材</legend>
            {#each textbooks as book (book.id)}
              <label class="book-option" class:selected={selectedId === book.id}>
                <input
                  type="radio"
                  name="chinese-textbook"
                  value={book.id}
                  checked={selectedId === book.id}
                  onchange={() => (selectedId = book.id)}
                />
                <span class="radio-mark" aria-hidden="true"></span>
                <span class="option-copy">
                  <span class="option-name">{book.name}</span>
                  <span class="option-meta">{bookMeta(book)}</span>
                </span>
                {#if book.id === currentId}
                  <span class="current-badge">当前</span>
                {/if}
              </label>
            {/each}
          </fieldset>
        {/if}

        <footer class="panel-actions">
          <button
            class="primary-button"
            type="button"
            disabled={savingTextbook || !selectedDiffers}
            onclick={saveTextbookChoice}
          >{savingTextbook ? "保存中…" : selectedDiffers ? "保存教材" : "已是当前教材"}</button>
          {#if textbookFeedback}
            <span class="feedback" role="status">{textbookFeedback}</span>
          {/if}
        </footer>
      </section>
    {:else}
      <section class="paper-panel" aria-labelledby="plan-title">
        <header class="panel-heading">
          <div>
            <span class="panel-kicker">学习计划</span>
            <h2 id="plan-title">语文学习计划</h2>
          </div>
          {#if currentBook}
            <span class="plan-book">{currentBook.name}</span>
          {/if}
        </header>

        {#if currentId == null}
          <div class="inline-state">请先选择语文教材</div>
        {:else if planLoading}
          <div class="inline-state" role="status">正在读取学习计划…</div>
        {:else if planError}
          <div class="inline-state">
            <p>{planError}</p>
            <button class="secondary-button" type="button" onclick={loadPlan}>重新读取</button>
          </div>
        {:else if plan}
          <div class="plan-grid">
            <div><strong>{plan.totalWords}</strong><span>总字词数</span></div>
            <div><strong>{plan.remainingNewWords}</strong><span>剩余新词</span></div>
            <div><strong>{plan.todayNewCount}</strong><span>今日新字词</span></div>
            <div><strong>{plan.dueReviewCount}</strong><span>待复习</span></div>
            <div><strong>{plan.masteredReviewCount}</strong><span>已掌握</span></div>
            <div><strong>{plan.activeReviewCount}</strong><span>学习中</span></div>
          </div>

          <div class="plan-dates">
            <span>计划天数：{plan.durationDays ?? "未设置"}</span>
            <span>开始日期：{plan.startedOn || "未开始"}</span>
            <span>目标日期：{plan.targetDate || "未设置"}</span>
            <span>剩余天数：{plan.daysRemaining ?? "—"}</span>
          </div>

          <div class="plan-editor">
            <label>
              <span>完成天数</span>
              <input
                type="number"
                min="1"
                max="3650"
                step="1"
                bind:value={planDays}
                aria-label="完成天数"
              />
            </label>
            <button
              class="primary-button"
              type="button"
              disabled={savingPlan}
              onclick={savePlan}
            >{savingPlan ? "保存中…" : "保存计划"}</button>
            {#if planFeedback}
              <span class="feedback" role="status">{planFeedback}</span>
            {/if}
          </div>
          {#if plan.durationDays == null}
            <p class="plan-hint">未设置计划，已填入推荐天数 {plan.recommendedDays} 天，保存后生效。</p>
          {/if}
        {:else}
          <div class="inline-state">尚未读取到学习计划</div>
        {/if}
      </section>
    {/if}
  {/if}
</section>

<style>
  .settings-page {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .settings-heading {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .settings-heading h1 {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.8rem, 2.8vw, 2.4rem);
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .back-link {
    display: inline-flex;
    min-height: 38px;
    align-items: center;
    padding: 0 13px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 0.78rem;
    text-decoration: none;
  }

  .settings-tabs {
    display: inline-flex;
    align-self: flex-start;
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-pill);
    background: var(--paper-deep);
  }

  .settings-tabs button {
    min-height: 36px;
    padding: 0 16px;
    border: 0;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .settings-tabs button.active {
    color: var(--chinese-ink);
    background: var(--card);
    box-shadow: var(--shadow-sm);
    font-weight: 700;
  }

  .paper-panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: clamp(16px, 2vw, 22px);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: var(--shadow-sm);
  }

  .panel-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .panel-kicker {
    color: var(--chinese-ink);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .panel-heading h2 {
    margin: 4px 0 0;
    font-size: 1.2rem;
    font-weight: 650;
  }

  .status-pill,
  .current-badge {
    flex: none;
    padding: 4px 9px;
    border-radius: var(--radius-pill);
    color: var(--chinese-ink);
    background: var(--chinese-pale);
    font-size: 0.72rem;
    font-weight: 700;
  }

  .current-book {
    display: grid;
    gap: 5px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--chinese-pale);
  }

  .current-label {
    color: var(--chinese-ink);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .current-book strong {
    color: var(--ink);
    font-size: 0.92rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .current-meta {
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .book-options {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .book-options legend {
    margin-bottom: 8px;
    padding: 0;
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .book-option {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    cursor: pointer;
  }

  .book-option.selected {
    border-color: var(--chinese);
    background: var(--chinese-pale);
  }

  .book-option input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  .radio-mark {
    position: relative;
    width: 18px;
    height: 18px;
    flex: none;
    border: 1.5px solid var(--line-strong);
    border-radius: 50%;
    background: var(--card);
  }

  .book-option.selected .radio-mark {
    border-color: var(--chinese-ink);
  }

  .book-option.selected .radio-mark::after {
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background: var(--chinese-ink);
    content: "";
  }

  .option-copy {
    display: grid;
    min-width: 0;
    gap: 4px;
  }

  .option-name {
    color: var(--ink);
    font-size: 0.85rem;
    font-weight: 650;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .option-meta {
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .current-badge {
    margin-left: auto;
  }

  .panel-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }

  .feedback {
    color: var(--success-ink);
    font-size: 0.76rem;
  }

  .plan-book {
    max-width: 60%;
    color: var(--ink-soft);
    font-size: 0.74rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .plan-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }

  .plan-grid div {
    display: grid;
    align-content: center;
    gap: 4px;
    min-height: 72px;
    padding: 9px 10px;
    border-radius: var(--radius-md);
    background: var(--chinese-pale);
  }

  .plan-grid strong {
    color: var(--chinese-ink);
    font-family: var(--latin);
    font-size: 1.2rem;
    line-height: 1;
  }

  .plan-grid span {
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .plan-dates {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    color: var(--ink-soft);
    font-size: 0.75rem;
  }

  .plan-editor {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 10px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }

  .plan-editor label {
    display: grid;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .plan-editor input {
    width: 140px;
    min-height: 40px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: var(--card);
    font: inherit;
  }

  .plan-hint {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .page-state,
  .inline-state {
    display: grid;
    place-items: center;
    align-content: center;
    gap: 10px;
    min-height: 150px;
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 0.82rem;
    text-align: center;
  }

  .inline-state {
    min-height: 96px;
    border-radius: var(--radius-md);
    background: var(--paper-deep);
  }

  .inline-state p {
    margin: 0;
  }

  @media (max-width: 900px) {
    .plan-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 620px) {
    .settings-tabs {
      align-self: stretch;
    }

    .settings-tabs button {
      flex: 1;
    }

    .settings-heading h1 {
      font-size: 1.7rem;
    }

    .plan-book {
      max-width: 100%;
    }

    .plan-editor input {
      width: 100%;
    }

    .plan-editor label {
      width: 100%;
    }
  }
</style>

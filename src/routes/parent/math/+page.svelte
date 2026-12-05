<script lang="ts">
  import { onMount } from "svelte";
  import {
    executeCurriculumSwitch,
    getCurriculum,
    needsManualResolution,
    newIdempotencyKey,
    previewCurriculumSwitch,
    semesterText,
    type CurriculumResponse,
    type CurriculumTextbook,
    type SwitchItem,
    type SwitchPreview
  } from "../../../lib/parent-settings";

  let loading = $state(true);
  let loadError = $state("");
  let curriculum = $state<CurriculumResponse | null>(null);
  let mathTextbooks = $state<CurriculumTextbook[]>([]);
  let current = $state<CurriculumTextbook | null>(null);

  let targetId = $state<number | null>(null);
  let previewing = $state(false);
  let previewError = $state("");
  let preview = $state<SwitchPreview | null>(null);

  let choices = $state<Record<string, number | "unmapped">>({});
  let confirmUnmapped = $state(false);
  let executing = $state(false);
  let executeError = $state("");
  let executeKey = $state("");
  let successText = $state("");

  let manualItems = $derived(
    preview ? preview.items.filter(needsManualResolution) : []
  );
  let hasUnmapped = $derived(
    Boolean(preview && (preview.summary.unmapped > 0 || manualItems.some((item) => item.unmapped)))
  );
  let unresolved = $derived(
    manualItems.some((item) => {
      const choice = choices[item.resolutionKey];
      if (choice === undefined) return true;
      if (choice === "unmapped") return !confirmUnmapped;
      return false;
    })
  );

  function errorText(cause: unknown, fallback: string) {
    const error = cause as { status?: number; code?: string; message?: string };
    if (error.code === "PREVIEW_STALE" || error.status === 409) {
      return "预演结果已过期，请重新预演后再确认";
    }
    if (error.status === 404) return "没有找到目标教材，请重新选择";
    if (error.status === 400) return error.message || "请求内容不符合要求";
    return fallback;
  }

  function reviewLabel(status: string) {
    if (status === "self_reviewed") return "已自校";
    if (status === "verified") return "已复核";
    return "未复核";
  }

  function textbookMeta(book: CurriculumTextbook) {
    return `${book.grade} 年级 · ${semesterText(book.semester)} · ${book.edition}`;
  }

  function candidatePoints(item: SwitchItem) {
    if (!preview) return [];
    if (item.candidateTargetPointIds.length > 0) {
      return preview.targetPoints.filter((point) =>
        item.candidateTargetPointIds.includes(point.id)
      );
    }
    return preview.targetPoints;
  }

  async function loadCurriculum() {
    loading = true;
    loadError = "";
    try {
      const data = await getCurriculum();
      curriculum = data;
      mathTextbooks = data.textbooks.filter(
        (book) => book.subject === "math" && book.selectable
      );
      current =
        data.currentTextbook?.subject === "math"
          ? data.currentTextbook
          : mathTextbooks[0] ?? null;
      targetId = null;
    } catch (cause) {
      loadError = errorText(cause, "数学教材读取失败，请重试");
    } finally {
      loading = false;
    }
  }

  async function startPreview() {
    if (!targetId || previewing) return;
    if (current && targetId === current.id) return;
    previewing = true;
    previewError = "";
    executeError = "";
    successText = "";
    preview = null;
    choices = {};
    confirmUnmapped = false;
    executeKey = "";
    try {
      const result = await previewCurriculumSwitch(targetId);
      if (result.alreadyCurrent) {
        previewError = "目标教材就是当前教材，无需切换";
        return;
      }
      preview = result;
    } catch (cause) {
      previewError = errorText(cause, "预演失败，请稍后重试");
    } finally {
      previewing = false;
    }
  }

  function cancelPreview() {
    preview = null;
    choices = {};
    confirmUnmapped = false;
    previewError = "";
    executeError = "";
    executeKey = "";
  }

  async function executeSwitch() {
    if (!preview || !current || executing || unresolved) return;
    const mappingChoices: Record<string, number | "unmapped"> = {};
    for (const item of manualItems) {
      const choice = choices[item.resolutionKey];
      if (choice !== undefined) mappingChoices[item.resolutionKey] = choice;
    }
    if (!executeKey) executeKey = newIdempotencyKey();
    executing = true;
    executeError = "";
    try {
      const result = await executeCurriculumSwitch({
        targetTextbookId: preview.targetTextbook.id,
        previewToken: preview.previewToken,
        mappingChoices,
        confirmUnmapped,
        idempotencyKey: executeKey
      });
      const targetName = preview.targetTextbook.displayName;
      preview = null;
      choices = {};
      confirmUnmapped = false;
      executeKey = "";
      successText = result.alreadyCurrent
        ? "当前已是目标教材"
        : `已切换到「${targetName}」`;
      await loadCurriculum();
    } catch (cause) {
      const expired = (cause as { code?: string }).code === "PREVIEW_STALE";
      if (expired) {
        preview = null;
        choices = {};
        confirmUnmapped = false;
        executeKey = "";
        executeError = "";
        previewError = "预演结果已过期，请重新预演后再确认";
      } else {
        executeError = errorText(cause, "切换失败，请稍后重试");
      }
    } finally {
      executing = false;
    }
  }

  onMount(() => {
    void loadCurriculum();
  });
</script>

<svelte:head>
  <title>数学设置 · 家长中心</title>
</svelte:head>

<section class="settings-page" aria-labelledby="math-title">
  <header class="settings-heading">
    <a class="back-link" href="/parent">返回家长中心</a>
    <h1 id="math-title">数学设置</h1>
  </header>

  {#if loading}
    <div class="page-state" role="status">正在读取数学教材…</div>
  {:else if loadError}
    <div class="page-state">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={loadCurriculum}>重新读取</button>
    </div>
  {:else}
    <section class="paper-panel" aria-labelledby="math-textbook-title">
      <header class="panel-heading">
        <div>
          <span class="panel-kicker">教材与错题范围</span>
          <h2 id="math-textbook-title">数学教材</h2>
        </div>
        <span class="status-pill">{current ? "已配置" : "待配置"}</span>
      </header>

      {#if current}
        <div class="current-book">
          <span class="current-label">当前教材</span>
          <strong>{current.displayName}</strong>
          <span class="current-meta">{textbookMeta(current)} · {current.publisher}</span>
        </div>
      {:else}
        <div class="inline-state">当前没有可用的数学教材</div>
      {/if}

      {#if successText}
        <p class="feedback" role="status">{successText}。数学题库与复习范围已按最新教材重新读取。</p>
      {/if}

      {#if !preview}
        <fieldset class="book-options">
          <legend>切换目标教材</legend>
          {#each mathTextbooks as book (book.id)}
            <label
              class="book-option"
              class:selected={targetId === book.id}
              class:is-current={current?.id === book.id}
            >
              <input
                type="radio"
                name="math-textbook"
                value={book.id}
                checked={targetId === book.id}
                disabled={current?.id === book.id}
                onchange={() => (targetId = book.id)}
              />
              <span class="radio-mark" aria-hidden="true"></span>
              <span class="option-copy">
                <span class="option-name">{book.displayName}</span>
                <span class="option-meta">
                  {textbookMeta(book)} · {book.publisher} · {reviewLabel(book.reviewStatus)}
                </span>
              </span>
              {#if current?.id === book.id}
                <span class="current-badge">当前</span>
              {/if}
            </label>
          {/each}
        </fieldset>

        <footer class="panel-actions">
          <button
            class="primary-button"
            type="button"
            disabled={previewing || targetId == null || targetId === current?.id}
            onclick={startPreview}
          >{previewing ? "正在预演…" : "预演切换影响"}</button>
          {#if previewError}
            <span class="error-text" role="alert">{previewError}</span>
          {/if}
        </footer>
      {:else}
        <section class="preview-block" aria-labelledby="preview-title">
          <header class="preview-heading">
            <div>
              <span class="panel-kicker">切换预演</span>
              <h3 id="preview-title">{current?.displayName} → {preview.targetTextbook.displayName}</h3>
            </div>
            <button class="secondary-button compact" type="button" onclick={cancelPreview}>重新选择</button>
          </header>

          <div class="impact-grid" aria-label="预演影响摘要">
            <div><strong>{preview.summary.affectedMistakes}</strong><span>受影响错题</span></div>
            <div><strong>{preview.summary.autoMapped}</strong><span>自动映射</span></div>
            <div><strong>{preview.summary.needsConfirmation}</strong><span>需人工确认</span></div>
            <div><strong>{preview.summary.unmapped}</strong><span>未覆盖</span></div>
            <div><strong>{preview.summary.conflicts}</strong><span>冲突</span></div>
          </div>

          <p class="preview-note">
            映射版本 {preview.mappingVersion}。题目、答案、作答与复习状态会保留，仅更新教材知识点关系。
          </p>

          {#if preview.newTargetPoints.length > 0}
            <p class="preview-line">目标教材新增知识点：
              {preview.newTargetPoints.map((point) => point.name).join("、")}
            </p>
          {/if}

          {#if manualItems.length > 0}
            <div class="manual-list">
              <h4>需要确认的题目</h4>
              {#each manualItems as item (item.mistakeId)}
                <article class="manual-item">
                  <p class="question">{item.question}</p>
                  <p class="mapping-note">
                    原知识点：{item.beforeKnowledgePoint}
                    {#if item.targetKnowledgePoint} · 建议：{item.targetKnowledgePoint}{/if}
                    {#if item.note} · {item.note}{/if}
                  </p>
                  <label class="choice-field">
                    <span>目标知识点</span>
                    <select
                      value={choices[item.resolutionKey] === undefined ? "" : String(choices[item.resolutionKey])}
                      onchange={(event) => {
                        const value = event.currentTarget.value;
                        choices[item.resolutionKey] = value === "unmapped" ? "unmapped" : Number(value);
                      }}
                    >
                      <option value="">请选择</option>
                      {#each candidatePoints(item) as point}
                        <option value={String(point.id)}>{point.name} · {point.unitTitle}</option>
                      {/each}
                      <option value="unmapped">保留为待归类</option>
                    </select>
                  </label>
                </article>
              {/each}
            </div>
          {:else}
            <p class="preview-line">本次无需逐题确认，可直接确认切换。</p>
          {/if}

          {#if hasUnmapped}
            <label class="confirm-unmapped">
              <input type="checkbox" bind:checked={confirmUnmapped} />
              <span>我已确认接受未覆盖的知识点保留为“待归类”</span>
            </label>
          {/if}

          {#if executeError}
            <p class="error-text" role="alert">{executeError}
              {#if executeError.includes("过期")}
                <button class="text-button" type="button" onclick={() => { executeError = ""; void startPreview(); }}>重新预演</button>
              {/if}
            </p>
          {/if}

          <footer class="panel-actions">
            <button class="secondary-button" type="button" onclick={cancelPreview}>取消</button>
            <button
              class="primary-button"
              type="button"
              disabled={executing || unresolved}
              onclick={executeSwitch}
            >{executing ? "切换中…" : "确认切换教材"}</button>
            {#if unresolved}
              <span class="hint">请先处理全部需确认题目</span>
            {/if}
          </footer>
        </section>
      {/if}
    </section>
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
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .panel-kicker {
    color: var(--math-ink);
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
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.72rem;
    font-weight: 700;
  }

  .current-book {
    display: grid;
    gap: 5px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    background: var(--math-pale);
  }

  .current-label {
    color: var(--math-ink);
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
    border-color: var(--math);
    background: var(--math-pale);
  }

  .book-option.is-current {
    cursor: default;
    opacity: 0.75;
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
    border-color: var(--math-ink);
  }

  .book-option.selected .radio-mark::after {
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background: var(--math-ink);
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
    line-height: 1.5;
    overflow-wrap: anywhere;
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
    margin: 0;
    padding: 8px 11px;
    border-radius: var(--radius-sm);
    color: var(--success-ink);
    background: var(--success-pale);
    font-size: 0.78rem;
  }

  .error-text {
    margin: 0;
    color: var(--error);
    font-size: 0.78rem;
  }

  .preview-block {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--paper-deep);
  }

  .preview-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .preview-heading h3 {
    margin: 4px 0 0;
    font-size: 0.95rem;
    font-weight: 650;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .compact {
    min-height: 34px;
    padding: 0 11px;
    font-size: 0.74rem;
  }

  .impact-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;
  }

  .impact-grid div {
    display: grid;
    gap: 4px;
    min-height: 66px;
    align-content: center;
    padding: 9px 10px;
    border-radius: var(--radius-md);
    background: var(--card);
  }

  .impact-grid strong {
    color: var(--math-ink);
    font-family: var(--latin);
    font-size: 1.15rem;
    line-height: 1;
  }

  .impact-grid span {
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .preview-note,
  .preview-line,
  .hint {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.74rem;
    line-height: 1.6;
  }

  .manual-list {
    display: grid;
    gap: 8px;
  }

  .manual-list h4 {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .manual-item {
    display: grid;
    gap: 7px;
    padding: 11px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--card);
  }

  .question {
    margin: 0;
    color: var(--ink);
    font-size: 0.82rem;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .mapping-note {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .choice-field {
    display: grid;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .choice-field select {
    width: 100%;
    min-height: 40px;
    padding: 0 32px 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background:
      linear-gradient(45deg, transparent 50%, var(--ink-soft) 50%) calc(100% - 17px) 50% / 6px 6px no-repeat,
      linear-gradient(135deg, var(--ink-soft) 50%, transparent 50%) calc(100% - 12px) 50% / 6px 6px no-repeat,
      var(--card);
    font: inherit;
    appearance: none;
  }

  .confirm-unmapped {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    color: var(--ink);
    font-size: 0.78rem;
    line-height: 1.5;
  }

  .confirm-unmapped input {
    width: 18px;
    height: 18px;
    flex: none;
    margin-top: 2px;
    accent-color: var(--math-ink);
  }

  .text-button {
    padding: 0;
    border: 0;
    color: var(--math-ink);
    background: none;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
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

  @media (max-width: 900px) {
    .impact-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 620px) {
    .settings-heading h1 {
      font-size: 1.7rem;
    }

    .impact-grid {
      gap: 6px;
    }

    .impact-grid div {
      min-height: 58px;
      padding: 8px;
    }

    .impact-grid strong {
      font-size: 1rem;
    }
  }
</style>

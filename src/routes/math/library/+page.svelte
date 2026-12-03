<script lang="ts">
  import { onMount, tick } from "svelte";
  import { api } from "../../../lib/api";

  type CategoryFilter = "mistake" | "all";

  interface Attachment {
    id: number;
    mimeType: string;
    displayUrl: string;
  }

  interface Question {
    id: number;
    question: string;
    studentAnswer?: string;
    knowledgePoint?: string;
    status: "new" | "practicing" | "relearning" | "mastered";
    dueAt?: string | null;
    parts?: Array<{ label?: string; prompt?: string }>;
    attachments?: Attachment[];
  }

  interface QuestionList {
    total: number;
    questions: Question[];
  }

  const statusOptions = [
    ["all", "全部状态"],
    ["new", "待复习"],
    ["practicing", "练习中"],
    ["relearning", "需巩固"],
    ["mastered", "已掌握"]
  ] as const;

  let loading = $state(true);
  let loadError = $state("");
  let questions = $state<Question[]>([]);
  let category = $state<CategoryFilter>("mistake");
  let status = $state("all");
  let query = $state("");
  let page = $state(1);
  let pageSize = $state(10);
  let selected = $state<Question | null>(null);

  function filterQuestions(items: Question[]) {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (status !== "all" && item.status !== status) return false;
      if (!needle) return true;
      return [
        item.question,
        item.studentAnswer,
        item.knowledgePoint,
        ...(item.parts || []).flatMap((part) => [part.label, part.prompt])
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }

  let filtered = $derived(filterQuestions(questions));
  let pageCount = $derived(
    Math.max(1, Math.ceil(filtered.length / pageSize))
  );
  let visibleQuestions = $derived(
    filtered.slice((page - 1) * pageSize, page * pageSize)
  );

  function statusLabel(value: Question["status"]) {
    return (
      statusOptions.find(([key]) => key === value)?.[1] || value
    );
  }

  function dueLabel(question: Question) {
    if (!question.dueAt) return "已掌握";
    const date = new Date(question.dueAt);
    return Number.isNaN(date.getTime())
      ? ""
      : `到期 ${date.toLocaleDateString("zh-CN")}`;
  }

  async function load() {
    loading = true;
    loadError = "";
    try {
      const params = new URLSearchParams();
      if (category === "mistake") params.set("category", "mistake");
      const suffix = params.size ? `?${params.toString()}` : "";
      const data = await api<QuestionList>(`/questions${suffix}`);
      questions = data.questions;
      page = 1;
      const filteredData = filterQuestions(data.questions);
      selected = window.matchMedia("(max-width: 620px)").matches
        ? null
        : filteredData.find((item) => item.status !== "mastered") ||
          filteredData[0] ||
          null;
    } catch (error) {
      loadError = error instanceof Error ? error.message : "题库加载失败。";
    } finally {
      loading = false;
    }
  }

  async function openQuestion(question: Question) {
    selected = question;
    try {
      selected = await api<Question>(`/questions/${question.id}`);
    } catch {
      // Keep the list snapshot if the detail is temporarily unavailable.
    }
  }

  function changeCategory(next: CategoryFilter) {
    if (category === next) return;
    category = next;
    selected = null;
    void load();
  }

  async function filterChanged() {
    page = 1;
    await tick();
    if (!filtered.some((item) => item.id === selected?.id)) {
      selected = window.matchMedia("(max-width: 620px)").matches
        ? null
        : filtered[0] || null;
    }
  }

  $effect(() => {
    if (page > pageCount) page = pageCount;
  });

  onMount(() => {
    const media = window.matchMedia("(max-width: 620px)");
    const updatePageSize = () => {
      pageSize = media.matches ? 6 : 10;
      page = 1;
    };
    updatePageSize();
    media.addEventListener("change", updatePageSize);
    void load();
    return () => media.removeEventListener("change", updatePageSize);
  });
</script>

<svelte:head>
  <title>数学题库 · 学习中心</title>
</svelte:head>

<section class="library-page" aria-labelledby="library-title">
  <header class="library-heading">
    <a class="back-link" href="/math">返回</a>
    <h1 id="library-title">数学 · 题库</h1>
  </header>

  <div class="library-filters">
    <div class="segmented" role="group" aria-label="题目分类">
      <button
        type="button"
        class:active={category === "mistake"}
        aria-pressed={category === "mistake"}
        onclick={() => changeCategory("mistake")}
      >
        错题
      </button>
      <button
        type="button"
        class:active={category === "all"}
        aria-pressed={category === "all"}
        onclick={() => changeCategory("all")}
      >
        全部题目
      </button>
    </div>
    <label class="search-field">
      <span>搜索</span>
      <input
        type="search"
        bind:value={query}
        oninput={filterChanged}
        placeholder="题目、知识点"
      />
    </label>
    <label class="status-field">
      <span>状态</span>
      <select
        bind:value={status}
        onchange={filterChanged}
      >
        {#each statusOptions as [value, label]}
          <option value={value}>{label}</option>
        {/each}
      </select>
    </label>
  </div>

  {#if loading}
    <div class="library-state" role="status">正在加载题库…</div>
  {:else if loadError}
    <div class="library-state">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={load}>
        重新加载
      </button>
    </div>
  {:else if !filtered.length}
    <div class="library-state">
      <p>{category === "mistake" ? "没有符合条件的错题" : "没有符合条件的题目"}</p>
    </div>
  {:else}
    <div class="library-content">
      <section class="question-list" aria-label="题目列表">
        <div class="question-list-scroll">
          {#each visibleQuestions as question}
            <button
              type="button"
              class:active={selected?.id === question.id}
              onclick={() => openQuestion(question)}
            >
              <span class:mastered={question.status === "mastered"} class="status-dot"></span>
              <span class="question-copy">
                <strong>{question.question || "图片题"}</strong>
                <span>{question.knowledgePoint || "未分类"} · {statusLabel(question.status)}</span>
              </span>
            </button>
          {/each}
        </div>
        <div class="pager">
          <button
            class="secondary-button"
            type="button"
            disabled={page <= 1}
            onclick={() => (page -= 1)}
          >上一页</button>
          <span>{page} / {pageCount} · {filtered.length} 题</span>
          <button
            class="secondary-button"
            type="button"
            disabled={page >= pageCount}
            onclick={() => (page += 1)}
          >下一页</button>
        </div>
      </section>

      {#if selected}
        <aside class="question-detail" aria-label="题目详情">
          <button
            class="detail-close"
            type="button"
            aria-label="关闭题目详情"
            onclick={() => (selected = null)}
          >×</button>
          <div class="detail-meta">
            <span>{selected.knowledgePoint || "未分类"}</span>
            <span>{statusLabel(selected.status)}</span>
            <span>{dueLabel(selected)}</span>
          </div>
          <h2>{selected.question || "图片题"}</h2>
          {#if selected.studentAnswer}
            <p class="student-answer"><strong>学生答案</strong>{selected.studentAnswer}</p>
          {/if}
          {#if selected.parts?.length}
            <div class="part-list">
              {#each selected.parts as part, index}
                <p><strong>{part.label || `第 ${index + 1} 小问`}</strong>{part.prompt || ""}</p>
              {/each}
            </div>
          {/if}
          {#if selected.attachments?.length}
            <div class="attachment-list">
              {#each selected.attachments as attachment}
                <img src={attachment.displayUrl} alt="题目附件" />
              {/each}
            </div>
          {/if}
        </aside>
      {/if}
    </div>
  {/if}
</section>

<style>
  .library-page {
    display: flex;
    width: min(100%, 1080px);
    height: calc(100dvh - 154px);
    min-height: 500px;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
    margin: 0 auto;
  }

  .library-heading {
    display: flex;
    flex: none;
    align-items: center;
    gap: 14px;
  }

  .library-heading h1 {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.6rem, 2.8vw, 2.3rem);
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .back-link {
    display: inline-flex;
    min-height: 38px;
    align-items: center;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
  }

  .library-filters {
    display: grid;
    flex: none;
    grid-template-columns: auto minmax(180px, 1fr) auto;
    align-items: end;
    gap: 10px;
  }

  .segmented {
    display: flex;
    padding: 3px;
    border-radius: 9px;
    background: var(--math-pale);
  }

  .segmented button {
    min-height: 38px;
    padding: 0 13px;
    border: 0;
    border-radius: 7px;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
  }

  .segmented button.active {
    color: var(--ink);
    background: #ffffff;
  }

  .search-field,
  .status-field {
    display: grid;
    gap: 2px;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .search-field input,
  .status-field select {
    min-height: 40px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    color: var(--ink);
    background: #ffffff;
  }

  .library-state,
  .library-content {
    min-height: 0;
    flex: 1;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--card);
  }

  .library-state {
    display: grid;
    place-items: center;
    align-content: center;
    gap: 10px;
    color: var(--ink-soft);
  }

  .library-state p {
    margin: 0;
  }

  .library-content {
    display: grid;
    grid-template-columns: minmax(260px, 0.8fr) minmax(0, 1.2fr);
    gap: 0;
    overflow: hidden;
  }

  .question-list {
    display: flex;
    min-height: 0;
    flex-direction: column;
    border-right: 1px solid var(--line);
  }

  .question-list-scroll {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 7px;
    overflow-y: auto;
    padding: 12px;
  }

  .question-list-scroll > button {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 11px;
    border: 1px solid transparent;
    border-radius: 9px;
    color: var(--ink);
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .question-list-scroll > button:hover,
  .question-list-scroll > button.active {
    border-color: var(--line);
    background: var(--math-pale);
  }

  .status-dot {
    width: 7px;
    height: 7px;
    flex: none;
    margin-top: 7px;
    border-radius: 50%;
    background: var(--notice);
  }

  .status-dot.mastered {
    background: var(--success);
  }

  .question-copy {
    display: grid;
    min-width: 0;
    gap: 4px;
  }

  .question-copy strong {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-size: 0.9rem;
    font-weight: 600;
  }

  .question-copy span {
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .pager {
    display: grid;
    flex: none;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-top: 1px solid var(--line);
  }

  .pager .secondary-button {
    min-height: 36px;
    padding: 0 10px;
    font-size: 0.75rem;
  }

  .pager span {
    color: var(--ink-soft);
    font-size: 0.72rem;
    text-align: center;
  }

  .question-detail {
    position: relative;
    min-height: 0;
    overflow-y: auto;
    padding: 22px;
  }

  .question-detail h2 {
    margin: 14px 0;
    font-size: 1.2rem;
    font-weight: 600;
    line-height: 1.7;
    white-space: pre-line;
  }

  .detail-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-right: 34px;
    color: var(--ink-soft);
    font-size: 0.75rem;
  }

  .detail-meta span {
    padding: 3px 7px;
    border-radius: 6px;
    background: var(--math-pale);
  }

  .detail-close {
    position: absolute;
    top: 14px;
    right: 14px;
    width: 32px;
    height: 32px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #ffffff;
    cursor: pointer;
  }

  .student-answer,
  .part-list p {
    display: grid;
    gap: 3px;
    margin: 10px 0;
    color: var(--ink-soft);
    white-space: pre-line;
  }

  .attachment-list {
    display: grid;
    gap: 10px;
    margin-top: 14px;
  }

  .attachment-list img {
    width: 100%;
    max-height: 360px;
    object-fit: contain;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
  }

  @media (max-width: 620px) {
    .library-page {
      height: calc(100dvh - 174px);
      min-height: 0;
    }

    .library-filters {
      grid-template-columns: 1fr 1fr;
    }

    .segmented {
      grid-column: 1 / -1;
    }

    .library-content {
      display: block;
      overflow: hidden;
    }

    .question-list {
      height: 100%;
      border-right: 0;
    }

    .question-detail {
      position: fixed;
      z-index: 70;
      inset: 72px 14px 78px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #ffffff;
      box-shadow: 0 18px 55px rgba(61, 57, 45, 0.2);
    }
  }
</style>

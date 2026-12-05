<script lang="ts">
  import { onMount, tick } from "svelte";
  import { api } from "../../../lib/api";
  import QuestionTagEditor from "../../../lib/components/QuestionTagEditor.svelte";
  import {
    listQuestionTags,
    type TagSummary
  } from "../../../lib/question-tags";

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
    tags?: string[];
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

  let tagFilter = $state("");
  let tagPanelOpen = $state(false);
  let tagQuery = $state("");
  let tagOptions = $state<TagSummary[]>([]);
  let tagTotal = $state(0);
  let tagLoading = $state(false);
  let tagError = $state("");
  let editingTags = $state(false);

  function filterQuestions(items: Question[]) {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (status !== "all" && item.status !== status) return false;
      if (tagFilter && !(item.tags || []).includes(tagFilter)) return false;
      if (!needle) return true;
      return [
        item.question,
        item.studentAnswer,
        item.knowledgePoint,
        ...(item.tags || []),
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
      params.set("subject", "math");
      if (category === "mistake") params.set("category", "mistake");
      if (tagFilter) params.set("tag", tagFilter);
      const suffix = `?${params.toString()}`;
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
    editingTags = false;
    selected = question;
    try {
      selected = await api<Question>(`/questions/${question.id}`);
    } catch {
      // Keep the list snapshot if the detail is temporarily unavailable.
    }
  }

  async function loadTagOptions() {
    if (tagLoading) return;
    tagLoading = true;
    tagError = "";
    try {
      const data = await listQuestionTags("math", tagQuery, 50);
      tagOptions = data.tags;
      tagTotal = data.total;
    } catch (cause) {
      const failure = cause as { status?: number };
      tagError =
        failure.status === 404
          ? "标签服务暂不可用"
          : "标签加载失败，请重试";
      tagOptions = [];
      tagTotal = 0;
    } finally {
      tagLoading = false;
    }
  }

  function toggleTagPanel() {
    tagPanelOpen = !tagPanelOpen;
    if (tagPanelOpen) {
      tagQuery = "";
      void loadTagOptions();
    }
  }

  function selectTag(name: string) {
    tagFilter = name;
    tagPanelOpen = false;
    page = 1;
    selected = null;
    void load();
  }

  function clearTagFilter() {
    if (!tagFilter) return;
    selectTag("");
  }

  function handleTagsSaved(nextTags: string[]) {
    editingTags = false;
    const id = selected?.id;
    if (id == null) return;
    questions = questions.map((item) =>
      item.id === id ? { ...item, tags: nextTags } : item
    );
    if (selected) selected = { ...selected, tags: nextTags };
    if (tagPanelOpen) void loadTagOptions();
    if (tagFilter && !nextTags.includes(tagFilter)) void load();
  }

  $effect(() => {
    if (!tagPanelOpen) return;
    const queryValue = tagQuery;
    const timer = window.setTimeout(() => {
      tagOptions = [];
      void loadTagOptions();
    }, 260);
    return () => window.clearTimeout(timer);
  });

  function changeCategory(next: CategoryFilter) {
    if (category === next) return;
    category = next;
    selected = null;
    editingTags = false;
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
    <div class="filter-row">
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

      <div class="tag-filter">
        <button
          class="tag-toggle"
          class:active={Boolean(tagFilter)}
          type="button"
          aria-expanded={tagPanelOpen}
          onclick={toggleTagPanel}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3.5 4.2h5.2l8 8-4.5 4.5-8-8V4.2Z" />
            <circle cx="7" cy="7" r="1.1" />
          </svg>
          <span class="tag-toggle-label">{tagFilter || "全部标签"}</span>
        </button>
        {#if tagFilter}
          <button
            class="tag-clear"
            type="button"
            aria-label="清除标签筛选"
            onclick={clearTagFilter}
          >×</button>
        {/if}

        {#if tagPanelOpen}
          <div class="tag-panel">
            <input
              type="search"
              bind:value={tagQuery}
              placeholder="搜索标签"
              aria-label="搜索标签"
            />
            <div class="tag-panel-list">
              {#if tagLoading}
                <p class="tag-panel-state">正在加载标签…</p>
              {:else if tagError}
                <p class="tag-panel-state">{tagError}</p>
              {:else}
                <button
                  class="tag-option"
                  class:active={!tagFilter}
                  type="button"
                  onclick={() => selectTag("")}
                >
                  <span>全部标签</span>
                  <span class="count">{tagTotal}</span>
                </button>
                {#each tagOptions as option}
                  <button
                    class="tag-option"
                    class:active={tagFilter === option.name}
                    type="button"
                    onclick={() => selectTag(option.name)}
                  >
                    <span class="name">{option.name}</span>
                    <span class="count">{option.questionCount}</span>
                  </button>
                {/each}
                {#if !tagOptions.length}
                  <p class="tag-panel-state">没有匹配的标签</p>
                {/if}
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </div>

    <div class="filter-fields">
      <label class="search-field">
        <span>搜索</span>
        <input
          type="search"
          bind:value={query}
          oninput={filterChanged}
          placeholder="题目、知识点、标签"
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
                {#if question.tags?.length}
                  <span class="question-tags">
                    {#each question.tags.slice(0, 3) as tag}
                      <span class="tag-chip">{tag}</span>
                    {/each}
                    {#if question.tags.length > 3}
                      <span class="tag-chip more">+{question.tags.length - 3}</span>
                    {/if}
                  </span>
                {/if}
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
          <div class="detail-tag-row">
            {#if selected.tags?.length}
              <div class="detail-tags" aria-label="题目标签">
                {#each selected.tags as tag}
                  <span class="tag-chip">{tag}</span>
                {/each}
              </div>
            {/if}
            <button
              class="tag-edit"
              type="button"
              onclick={() => (editingTags = true)}
            >编辑标签</button>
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

  {#if editingTags && selected}
    <QuestionTagEditor
      questionId={selected.id}
      subject="math"
      initialTags={selected.tags || []}
      onsave={handleTagsSaved}
      onclose={() => (editingTags = false)}
    />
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
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
  }

  .filter-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .filter-fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 132px;
    align-items: end;
    gap: 10px;
  }

  .tag-filter {
    position: relative;
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;
  }

  .tag-toggle {
    display: inline-flex;
    min-height: 34px;
    max-width: 220px;
    align-items: center;
    gap: 6px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .tag-toggle.active {
    border-color: var(--math);
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .tag-toggle svg {
    width: 15px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .tag-toggle-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-clear {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.8rem;
    line-height: 1;
    cursor: pointer;
  }

  .tag-panel {
    position: absolute;
    z-index: 20;
    top: calc(100% + 6px);
    right: 0;
    display: grid;
    width: min(280px, 78vw);
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--card);
    box-shadow: var(--shadow-md);
  }

  .tag-panel input {
    min-height: 34px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--ink);
    background: #fff;
    font-size: 0.78rem;
  }

  .tag-panel input:focus {
    border-color: var(--math);
    outline: none;
  }

  .tag-panel-list {
    display: grid;
    gap: 2px;
    max-height: 240px;
    overflow-y: auto;
  }

  .tag-option {
    display: flex;
    min-width: 0;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 8px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    text-align: left;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .tag-option:hover {
    background: var(--paper-deep);
  }

  .tag-option.active {
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .tag-option .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-option .count {
    flex: none;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .tag-panel-state {
    margin: 4px 8px;
    color: var(--ink-soft);
    font-size: 0.74rem;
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

  .question-tags,
  .detail-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .tag-chip {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    padding: 2px 7px;
    border: 1px solid var(--line);
    border-radius: 5px;
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.7rem;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .question-copy .tag-chip {
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .tag-chip.more {
    flex: none;
  }

  .detail-tag-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 8px 0 0;
    padding-right: 34px;
  }

  .detail-tags .tag-chip {
    font-size: 0.74rem;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .tag-edit {
    display: inline-flex;
    min-height: 26px;
    align-items: center;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 0.72rem;
    cursor: pointer;
  }

  .tag-edit:hover {
    color: var(--ink);
    border-color: var(--line-strong);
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
      gap: 6px;
    }

    .filter-row {
      flex-wrap: wrap;
    }

    .filter-fields {
      grid-template-columns: minmax(0, 1fr) 118px;
    }

    .tag-toggle {
      max-width: 46vw;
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

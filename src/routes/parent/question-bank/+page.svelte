<script lang="ts">
  import { onMount } from "svelte";
  import QuestionEditorDialog from "../../../lib/components/QuestionEditorDialog.svelte";
  import QuestionScanDialog from "../../../lib/components/QuestionScanDialog.svelte";
  import QuestionTagEditor from "../../../lib/components/QuestionTagEditor.svelte";
  import {
    QUESTION_GROUP_TYPE_LABELS,
    QUESTION_STATUS_LABELS,
    QUESTION_SUBJECTS,
    QUESTION_TYPES,
    answerTypeLabel,
    calculationLayoutLabel,
    deleteQuestionGroup,
    deleteMistake,
    getQuestion,
    getQuestionGroup,
    groupQuestionRecords,
    isChoiceQuestion,
    listQuestions,
    questionTypeLabel,
    removeQuestionGroupItem,
    subjectLabel,
    supportsCalculationLayout,
    updateQuestionGroup,
    type QuestionGroupBucket,
    type QuestionGroup,
    type QuestionGroupType,
    type QuestionRecord,
    type QuestionSubject,
    type QuestionType
  } from "../../../lib/question-bank";
  import {
    listQuestionTags,
    type TagSummary
  } from "../../../lib/question-tags";

  type Availability = number | null | "unavailable";
  type Category = "all" | "mistake" | "normal";
  type StatusFilter = "all" | "new" | "practicing" | "relearning" | "mastered";
  type TypeFilter = "all" | "choice" | QuestionType;
  type BankEntry =
    | { kind: "question"; question: QuestionRecord }
    | { kind: "group"; group: QuestionGroupBucket<QuestionRecord> };

  const PAGE_SIZE = 8;

  let subject = $state<QuestionSubject>("math");
  let counts = $state<Record<QuestionSubject, Availability>>({
    math: null,
    chinese: null,
    english: null
  });
  let questions = $state<QuestionRecord[]>([]);
  let total = $state(0);
  let loading = $state(false);
  let listError = $state("");
  let search = $state("");
  let category = $state<Category>("all");
  let statusFilter = $state<StatusFilter>("all");
  let typeFilter = $state<TypeFilter>("all");
  let tagFilter = $state("");
  let page = $state(1);
  let selected = $state<QuestionRecord | null>(null);
  let detailLoading = $state(false);
  let isMobile = $state(false);
  let tagPanelOpen = $state(false);
  let tagQuery = $state("");
  let tagOptions = $state<TagSummary[]>([]);
  let tagTotal = $state(0);
  let tagLoading = $state(false);
  let tagError = $state("");
  let pageNotice = $state("");
  let pageNoticeTimer: number | undefined;
  let expandedGroups = $state<Set<number>>(new Set());
  let imagePreview = $state<{ src: string; alt: string } | null>(null);
  let groupDetails = $state<Record<number, QuestionGroup>>({});
  let groupDetailBusy = $state<Set<number>>(new Set());
  let groupEditTarget = $state<QuestionGroup | null>(null);
  let groupEditTitle = $state("");
  let groupEditType = $state<QuestionGroupType>("general");
  let groupBusy = $state(false);
  let groupError = $state("");
  let groupDeleteTarget = $state<QuestionGroup | null>(null);
  let groupRemoveTarget = $state<{
    group: QuestionGroup;
    question: QuestionRecord;
  } | null>(null);

  let editorMode = $state<"create" | "edit" | null>(null);
  let editorQuestion = $state<QuestionRecord | null>(null);
  let editConfirmTarget = $state<QuestionRecord | null>(null);
  let deleteTarget = $state<QuestionRecord | null>(null);
  let deleteBusy = $state(false);
  let deleteError = $state("");
  let tagEditorTarget = $state<QuestionRecord | null>(null);
  let scanOpen = $state(false);
  let loadedSubjectRequest = 0;
  let detailRequest = 0;
  let tagRequest = 0;
  let controller: AbortController | null = null;
  let tagTimer: number | undefined;

  const CATEGORY_LABELS: Record<Category, string> = {
    all: "全部",
    mistake: "错题",
    normal: "普通题"
  };

  const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
    { value: "all", label: "全部状态" },
    { value: "new", label: "新题" },
    { value: "practicing", label: "练习中" },
    { value: "relearning", label: "重新学习" },
    { value: "mastered", label: "已掌握" }
  ];

  const TYPE_FILTER_OPTIONS: Array<{ value: TypeFilter; label: string }> = [
    { value: "all", label: "全部题型" },
    { value: "choice", label: "选择题" },
    ...QUESTION_TYPES.filter((item) => item.value !== "single_choice" && item.value !== "multiple_choice")
  ];

  let typeFilterOptions = $derived(
    subject === "math"
      ? TYPE_FILTER_OPTIONS
      : [
          { value: "all" as const, label: "全部题型" },
          { value: "general" as const, label: "未分类" }
        ]
  );

  const TYPE_LABELS = Object.fromEntries(
    QUESTION_TYPES.map((item) => [item.value, item.label])
  ) as Record<string, string>;

  let filteredQuestions = $derived.by(() => {
    const query = search.normalize("NFKC").trim().toLowerCase();
    return questions.filter((question) => {
      if (statusFilter !== "all" && question.status !== statusFilter) return false;
      if (typeFilter === "choice" && !isChoiceQuestion(question.questionType)) return false;
      if (
        typeFilter !== "all" &&
        typeFilter !== "choice" &&
        (question.questionType || "general") !== typeFilter
      ) {
        return false;
      }
      if (!query) return true;
      const tags = (question.tags || []).join(" ").toLowerCase();
      return (
        (question.question || "").toLowerCase().includes(query) ||
        (question.studentAnswer || "").toLowerCase().includes(query) ||
        (question.knowledgePoint || "").toLowerCase().includes(query) ||
        tags.includes(query)
      );
    });
  });

  let bankEntries = $derived.by<BankEntry[]>(() => {
    const groups = groupQuestionRecords(filteredQuestions);
    const loose = filteredQuestions.filter((question) => !question.groupId);
    return [
      ...groups.map((group) => ({ kind: "group" as const, group })),
      ...loose.map((question) => ({ kind: "question" as const, question }))
    ];
  });
  let pageCount = $derived(Math.max(1, Math.ceil(bankEntries.length / PAGE_SIZE)));
  let effectivePage = $derived(Math.min(page, pageCount));
  let pagedEntries = $derived(
    bankEntries.slice((effectivePage - 1) * PAGE_SIZE, effectivePage * PAGE_SIZE)
  );
  let visibleGroupIds = $derived(
    pagedEntries.flatMap((entry) =>
      entry.kind === "group" ? [entry.group.groupId] : []
    )
  );

  $effect(() => {
    void ensureGroupDetails(visibleGroupIds);
  });

  function countLabel(value: Availability) {
    if (value === null) return "读取中";
    if (value === "unavailable") return "未开放";
    return `${value} 道`;
  }

  function flash(message: string) {
    pageNotice = message;
    if (pageNoticeTimer) window.clearTimeout(pageNoticeTimer);
    pageNoticeTimer = window.setTimeout(() => {
      pageNotice = "";
    }, 5200);
  }

  function statusLabel(value: string) {
    return QUESTION_STATUS_LABELS[value] || value;
  }

  function categoryLabel(question: QuestionRecord) {
    const categories = question.categories || [];
    return categories.includes("mistake") ? "错题" : "普通题";
  }

  function shortDate(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("zh-CN", {
      month: "numeric",
      day: "numeric"
    });
  }

  function attachmentCount(question: QuestionRecord) {
    return question.attachments?.length || 0;
  }

  async function loadCounts() {
    const next = { ...counts };
    await Promise.all(
      QUESTION_SUBJECTS.map(async ({ value }) => {
        try {
          const data = await listQuestions(value);
          next[value] = data.total;
        } catch (cause) {
          const failure = cause as { status?: number; code?: string };
          next[value] =
            failure.status === 400 &&
            /QUESTION_SUBJECT|SUBJECT_/i.test(failure.code || "")
              ? "unavailable"
              : null;
        }
      })
    );
    counts = next;
  }

  async function reload(options: { selectId?: number; clear?: boolean } = {}) {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    const requestId = ++loadedSubjectRequest;
    loading = true;
    listError = "";
    try {
      const data = await listQuestions(subject, {
        category,
        tag: tagFilter || undefined,
        grouped: true,
        signal: current.signal
      });
      if (requestId !== loadedSubjectRequest) return;
      questions = data.questions;
      total = data.total;
      if (category === "all" && !tagFilter) {
        counts = { ...counts, [subject]: data.total };
      }

      if (options.selectId) {
        const target = data.questions.find((question) => question.id === options.selectId);
        if (target) {
          selected = target;
          if (isMobile) {
            await openQuestion(target);
          } else {
            await loadDetail(target.id);
          }
        } else {
          selected = null;
        }
      } else if (options.clear) {
        selected = null;
      } else if (isMobile) {
        selected = null;
      } else {
        const prior = selected?.id;
        const match = data.questions.find((question) => question.id === prior);
        selected = match || data.questions[0] || null;
        if (selected) await loadDetail(selected.id);
      }
    } catch (cause) {
      if (current.signal.aborted) return;
      const failure = cause as { status?: number; message?: string; code?: string };
      questions = [];
      total = 0;
      selected = null;
      listError =
        failure.status === 400 && /QUESTION_SUBJECT/i.test(failure.code || "")
          ? "当前学科题库暂不可用，请切换到可用学科。"
          : failure.message || "题库加载失败，请检查网络后重试。";
    } finally {
      if (requestId === loadedSubjectRequest) loading = false;
    }
  }

  async function loadDetail(id: number) {
    const requestId = ++detailRequest;
    detailLoading = true;
    try {
      const data = await getQuestion(id);
      if (requestId !== detailRequest) return;
      selected = data;
      questions = questions.map((question) =>
        question.id === data.id ? { ...question, ...data } : question
      );
    } catch {
      // 保留列表中的真实快照；不填充假详情。
    } finally {
      if (requestId === detailRequest) detailLoading = false;
    }
  }

  async function openQuestion(question: QuestionRecord) {
    selected = question;
    if (isMobile) detailLoading = true;
    await loadDetail(question.id);
    if (detailLoading) detailLoading = false;
  }

  function changeSubject(next: QuestionSubject) {
    if (next === subject || counts[next] === "unavailable") return;
    subject = next;
    typeFilter = "all";
    tagFilter = "";
    tagPanelOpen = false;
    if (tagTimer) window.clearTimeout(tagTimer);
    tagRequest += 1;
    tagLoading = false;
    page = 1;
    void reload();
  }

  function changeCategory(next: Category) {
    if (next === category) return;
    category = next;
    page = 1;
    void reload();
  }

  function changeStatus(next: StatusFilter) {
    statusFilter = next;
    page = 1;
  }

  function changeTypeFilter(next: TypeFilter) {
    typeFilter = next;
    page = 1;
  }

  function toggleGroup(groupId: number) {
    const next = new Set(expandedGroups);
    if (next.has(groupId)) next.delete(groupId);
    else next.add(groupId);
    expandedGroups = next;
  }

  function questionHeadline(question: QuestionRecord) {
    const text = question.question || "（图片题，无文字题干）";
    if (
      supportsCalculationLayout(question.questionType) &&
      question.calculationLayout
    ) {
      return `[计算·${calculationLayoutLabel(question.calculationLayout)}] ${text}`;
    }
    return text;
  }

  function questionImages(question: QuestionRecord) {
    return (question.attachments || []).filter(
      (attachment) => attachment.kind !== "answer"
    );
  }

  function calculationImages(question: QuestionRecord) {
    return (question.attachments || []).filter(
      (attachment) => attachment.kind === "answer"
    );
  }

  function openImagePreview(
    attachment: NonNullable<QuestionRecord["attachments"]>[number],
    alt: string
  ) {
    imagePreview = {
      src: attachment.displayUrl || attachment.originalUrl || attachment.url,
      alt
    };
  }

  async function ensureGroupDetails(ids: number[]) {
    const pending = ids.filter(
      (id) => !groupDetails[id] && !groupDetailBusy.has(id)
    );
    if (!pending.length) return;
    groupDetailBusy = new Set([...groupDetailBusy, ...pending]);
    await Promise.all(
      pending.map(async (id) => {
        try {
          const detail = await getQuestionGroup(id);
          groupDetails = { ...groupDetails, [id]: detail };
        } catch {
          // 列表中的真实题组摘要仍可展示；详细类型在打开时再重试。
        }
      })
    );
    const next = new Set(groupDetailBusy);
    for (const id of pending) next.delete(id);
    groupDetailBusy = next;
  }

  function groupTypeLabel(groupId: number): string {
    const type = groupDetails[groupId]?.groupType;
    return type ? QUESTION_GROUP_TYPE_LABELS[type] : "题组";
  }

  function groupConfirmedCount(groupId: number): number {
    const listEntry = bankEntries.find(
      (entry) => entry.kind === "group" && entry.group.groupId === groupId
    );
    const entries =
      groupDetails[groupId]?.questions ??
      (listEntry?.kind === "group" ? listEntry.group.questions : []);
    return entries.filter(
      (question) => question.completenessStatus === "confirmed"
    ).length;
  }

  async function loadGroupDetail(id: number) {
    try {
      const detail = await getQuestionGroup(id);
      groupDetails = { ...groupDetails, [id]: detail };
      return detail;
    } catch (cause) {
      flash(cause instanceof Error ? cause.message : "题组读取失败，请重试。");
      return null;
    }
  }

  function applySearch() {
    page = 1;
  }

  function toggleTagPanel() {
    tagPanelOpen = !tagPanelOpen;
    if (tagPanelOpen) {
      tagQuery = "";
      void loadTagOptions();
    }
  }

  function scheduleTagLoad() {
    if (tagTimer) window.clearTimeout(tagTimer);
    tagTimer = window.setTimeout(() => {
      void loadTagOptions();
    }, 260);
  }

  async function loadTagOptions() {
    const requestId = ++tagRequest;
    tagLoading = true;
    tagError = "";
    try {
      const data = await listQuestionTags(subject, tagQuery, 50);
      if (requestId !== tagRequest) return;
      tagOptions = data.tags;
      tagTotal = data.total;
    } catch (cause) {
      if (requestId !== tagRequest) return;
      const failure = cause as { status?: number; message?: string };
      tagError = failure.message || "标签加载失败，请重试";
      tagOptions = [];
      tagTotal = 0;
    } finally {
      if (requestId === tagRequest) tagLoading = false;
    }
  }

  function selectTag(name: string) {
    tagFilter = name;
    tagPanelOpen = false;
    page = 1;
    selected = null;
    void reload({ clear: true });
  }

  function clearTagFilter() {
    if (!tagFilter) return;
    tagFilter = "";
    page = 1;
    selected = null;
    void reload({ clear: true });
  }

  function pageTo(next: number) {
    page = Math.min(pageCount, Math.max(1, next));
  }

  function openCreate() {
    editorQuestion = null;
    editorMode = "create";
  }

  function requestEdit(question: QuestionRecord) {
    editConfirmTarget = question;
  }

  function confirmEdit() {
    if (!editConfirmTarget) return;
    editorQuestion = editConfirmTarget;
    editConfirmTarget = null;
    editorMode = "edit";
  }

  function closeEditor() {
    editorMode = null;
    editorQuestion = null;
  }

  function handleSaved(result: {
    id: number;
    changedFields?: string[];
    learningReset?: boolean;
    revision?: number;
    notice?: string;
    subject?: QuestionSubject;
  }) {
    const mode = editorMode;
    if (mode === "create") {
      closeEditor();
    }
    if (result.subject && result.subject !== subject) {
      subject = result.subject;
      page = 1;
    }
    flash(
      result.notice ||
        (mode === "create" ? "题目已创建并刷新列表。" : "修改已保存并刷新列表。")
    );
    void loadCounts();
    void reload({ selectId: result.id });
  }

  function requestDelete(question: QuestionRecord) {
    deleteTarget = question;
    deleteError = "";
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteBusy) return;
    deleteBusy = true;
    deleteError = "";
    try {
      await deleteMistake(deleteTarget.id);
      flash(`已删除题目 #${deleteTarget.id}。`);
      deleteTarget = null;
      selected = null;
      page = 1;
      void loadCounts();
      await reload({ clear: true });
    } catch (cause) {
      const failure = cause as { status?: number; message?: string };
      deleteError = failure.message || "删除失败，原题仍保留，请重试。";
    } finally {
      deleteBusy = false;
    }
  }

  function openTagEditor(question: QuestionRecord) {
    tagEditorTarget = question;
  }

  function handleTagsSaved(nextTags: string[]) {
    const target = tagEditorTarget;
    tagEditorTarget = null;
    if (!target) return;
    questions = questions.map((question) =>
      question.id === target.id ? { ...question, tags: nextTags } : question
    );
    if (selected?.id === target.id) selected = { ...selected, tags: nextTags };
    flash("标签已更新，列表与详情同步。");
    if (tagPanelOpen) void loadTagOptions();
    if (tagFilter && !nextTags.includes(tagFilter)) {
      void reload({ clear: true });
    }
  }

  async function openGroupEdit(groupId: number) {
    const group = groupDetails[groupId] || (await loadGroupDetail(groupId));
    if (!group) return;
    groupEditTarget = group;
    groupEditTitle = group.title;
    groupEditType = group.groupType;
    groupError = "";
  }

  function closeGroupEdit() {
    if (groupBusy) return;
    groupEditTarget = null;
    groupError = "";
  }

  async function saveGroupEdit() {
    if (!groupEditTarget || groupBusy) return;
    const title = groupEditTitle.trim();
    if (!title) {
      groupError = "题组标题不能为空";
      return;
    }
    groupBusy = true;
    groupError = "";
    try {
      const updated = await updateQuestionGroup(groupEditTarget.id, {
        title,
        groupType: groupEditType
      });
      groupDetails = { ...groupDetails, [updated.id]: updated };
      groupEditTarget = null;
      flash("题组已更新。");
      await reload({ clear: true });
    } catch (cause) {
      groupError = cause instanceof Error ? cause.message : "题组更新失败，请重试。";
    } finally {
      groupBusy = false;
    }
  }

  async function openGroupDelete(groupId: number) {
    const group = groupDetails[groupId] || (await loadGroupDetail(groupId));
    if (group) {
      groupDeleteTarget = group;
      groupError = "";
    }
  }

  async function confirmGroupDelete() {
    if (!groupDeleteTarget || groupBusy) return;
    groupBusy = true;
    groupError = "";
    try {
      await deleteQuestionGroup(groupDeleteTarget.id);
      const id = groupDeleteTarget.id;
      groupDeleteTarget = null;
      const nextDetails = { ...groupDetails };
      delete nextDetails[id];
      groupDetails = nextDetails;
      const nextExpanded = new Set(expandedGroups);
      nextExpanded.delete(id);
      expandedGroups = nextExpanded;
      selected = null;
      flash("题组已删除，组内题目已保留。");
      await reload({ clear: true });
    } catch (cause) {
      groupError = cause instanceof Error ? cause.message : "题组删除失败，请重试。";
    } finally {
      groupBusy = false;
    }
  }

  async function openGroupRemove(groupId: number, question: QuestionRecord) {
    const group = groupDetails[groupId] || (await loadGroupDetail(groupId));
    if (group) {
      groupRemoveTarget = { group, question };
      groupError = "";
    }
  }

  async function confirmGroupRemove() {
    if (!groupRemoveTarget || groupBusy) return;
    groupBusy = true;
    groupError = "";
    try {
      const groupId = groupRemoveTarget.group.id;
      await removeQuestionGroupItem(
        groupId,
        groupRemoveTarget.question.id
      );
      flash(`题目 #${groupRemoveTarget.question.id} 已移出题组，题目仍保留。`);
      groupRemoveTarget = null;
      try {
        const detail = await getQuestionGroup(groupId);
        groupDetails = { ...groupDetails, [groupId]: detail };
      } catch {
        const nextDetails = { ...groupDetails };
        delete nextDetails[groupId];
        groupDetails = nextDetails;
      }
      await reload({ clear: true });
    } catch (cause) {
      groupError = cause instanceof Error ? cause.message : "移出题组失败，请重试。";
    } finally {
      groupBusy = false;
    }
  }

  function handleImported(result: { scanId: number; importedCount: number }) {
    scanOpen = false;
    flash(`已从扫描 #${result.scanId} 导入 ${result.importedCount} 道题。`);
    page = 1;
    void loadCounts();
    void reload({ clear: true });
  }

  function closeDetail() {
    selected = null;
    detailRequest += 1;
    detailLoading = false;
  }

  onMount(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const sync = () => {
      isMobile = media.matches;
      if (isMobile && selected) selected = null;
    };
    sync();
    media.addEventListener("change", sync);
    void loadCounts();
    void reload({});
    return () => {
      media.removeEventListener("change", sync);
      controller?.abort();
      if (pageNoticeTimer) window.clearTimeout(pageNoticeTimer);
      if (tagTimer) window.clearTimeout(tagTimer);
    };
  });
</script>

{#snippet questionRow(question: QuestionRecord, nested = false)}
  <article
    class="question-row"
    class:selected={selected?.id === question.id}
    class:is-group-child={nested}
  >
    <button type="button" class="row-main" onclick={() => openQuestion(question)}>
      <span class="row-top">
        <strong>#{question.id}</strong>
        <span class={`status-pill status-${question.status}`}>{statusLabel(question.status)}</span>
        <span class="category-pill">{categoryLabel(question)}</span>
        {#if attachmentCount(question)}
          <span class="attachment-count">{attachmentCount(question)} 张图</span>
        {/if}
        <time>{shortDate(question.updatedAt)}</time>
      </span>
      <span class="row-question">{questionHeadline(question)}</span>
      <span class="row-bottom">
        <span class="type-pill">{questionTypeLabel(question.questionType)}</span>
        {#if supportsCalculationLayout(question.questionType) && question.calculationLayout}
          <span class="calculation-pill">{calculationLayoutLabel(question.calculationLayout)}</span>
        {/if}
        {#if nested && question.groupPosition}
          <span class="row-knowledge">组内第 {question.groupPosition} 题</span>
        {:else}
          <span class="row-knowledge">{question.knowledgePoint || "未填写知识点"}</span>
        {/if}
        {#if question.tags?.length}
          <span class="row-tags">
            {#each question.tags.slice(0, 3) as tag}
              <em>{tag}</em>
            {/each}
            {#if question.tags.length > 3}<em>+{question.tags.length - 3}</em>{/if}
          </span>
        {/if}
      </span>
    </button>
  </article>
{/snippet}

<svelte:head>
  <title>题库管理 · 家长中心</title>
</svelte:head>

<section class="bank-page" aria-labelledby="bank-title">
  <header class="page-head">
    <a class="crumb" href="/parent">家长中心 <span aria-hidden="true">/</span> 题库管理</a>
    <div class="head-row">
      <div>
        <h1 id="bank-title">题库管理</h1>
        <p>跨学科查看、录入和修正题目。当前学科与每次操作都会显式提交。</p>
      </div>
      <div class="head-actions">
        <button type="button" class="secondary-button" onclick={openCreate}>
          <span class="action-mark" aria-hidden="true">＋</span>手工录入
        </button>
        <button
          type="button"
          class="primary-button scan-entry"
          disabled={subject !== "math"}
          title={subject === "math" ? "选择或拍摄题目图片" : "OCR 暂不支持语文和英语"}
          onclick={() => (scanOpen = true)}
        >
          <span class="action-mark camera" aria-hidden="true"></span>
          {subject === "math" ? "拍照录入" : "拍照录入 · 暂不支持"}
        </button>
      </div>
    </div>
  </header>

  {#if pageNotice}
    <p class="page-notice" role="status">{pageNotice}</p>
  {/if}

  <div class="subject-tabs" role="tablist" aria-label="题库学科">
    {#each QUESTION_SUBJECTS as item}
      {@const availability = counts[item.value]}
      <button
        type="button"
        class="subject-tab"
        class:active={subject === item.value}
        class:unavailable={availability === "unavailable"}
        role="tab"
        aria-selected={subject === item.value}
        disabled={availability === "unavailable"}
        onclick={() => changeSubject(item.value)}
      >
        <span class={`subject-dot dot-${item.value}`} aria-hidden="true"></span>
        <strong>{item.label}</strong>
        <span>{countLabel(availability)}</span>
      </button>
    {/each}
  </div>

  <div class="bank-grid">
    <section class="list-column" aria-label="题目列表">
      <div class="filter-bar">
        <label class="search-field">
          <span class="search-icon" aria-hidden="true"></span>
          <input
            bind:value={search}
            type="search"
            placeholder="搜索题干、答案、知识点或标签"
            aria-label="搜索题目"
            oninput={applySearch}
          />
        </label>

        <div class="category-switch" role="group" aria-label="题目分类">
          {#each Object.entries(CATEGORY_LABELS) as [value, label]}
            <button
              type="button"
              class:active={category === value}
              onclick={() => changeCategory(value as Category)}
            >{label}</button>
          {/each}
        </div>

        <label class="select-field">
          <span class="visually-hidden">题目状态</span>
          <select bind:value={statusFilter} onchange={() => changeStatus(statusFilter)}>
            {#each STATUS_OPTIONS as option}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>

        <label class="select-field">
          <span class="visually-hidden">题型</span>
          <select
            bind:value={typeFilter}
            onchange={() => changeTypeFilter(typeFilter)}
          >
            {#each typeFilterOptions as option}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
        </label>

        <div class="tag-filter-wrap">
          <button
            type="button"
            class="tag-filter-button"
            class:active={Boolean(tagFilter)}
            onclick={toggleTagPanel}
          >
            <span>标签</span>
            <strong>{tagFilter || "筛选"}</strong>
          </button>
          {#if tagPanelOpen}
            <div class="tag-popover">
              <header>
                <strong>按标签筛选</strong>
                <span>{tagTotal} 个标签</span>
              </header>
              <input
                bind:value={tagQuery}
                type="search"
                placeholder="搜索标签"
                oninput={scheduleTagLoad}
              />
              <div class="tag-option-list">
                {#if tagLoading}
                  <p>正在读取标签…</p>
                {:else if tagError}
                  <p class="popover-error">{tagError}</p>
                {:else if tagOptions.length}
                  {#each tagOptions as tag}
                    <button type="button" onclick={() => selectTag(tag.name)}>
                      <span>{tag.name}</span>
                      <em>{tag.questionCount}</em>
                    </button>
                  {/each}
                {:else}
                  <p>该学科还没有标签。</p>
                {/if}
              </div>
            </div>
          {/if}
        </div>
      </div>

      {#if tagFilter}
        <div class="active-filter">
          <span>标签：{tagFilter}</span>
          <button type="button" aria-label="清除标签筛选" onclick={clearTagFilter}>×</button>
        </div>
      {/if}

      <div class="list-meta">
        <span>{loading ? "正在读取题库…" : `共 ${filteredQuestions.length} 道`}</span>
        {#if loading}
          <span class="mini-spinner" aria-hidden="true"></span>
        {/if}
      </div>

      <div class="question-list" aria-busy={loading}>
        {#if loading && !questions.length}
          <div class="list-state">
            <span class="spinner" aria-hidden="true"></span>
            <strong>正在读取题目…</strong>
          </div>
        {:else if listError}
          <div class="list-state error-state">
            <strong>题库暂不可用</strong>
            <p>{listError}</p>
            <button type="button" class="secondary-button compact" onclick={() => reload({ clear: true })}>
              重试
            </button>
          </div>
        {:else if !filteredQuestions.length}
          <div class="list-state">
            <strong>{questions.length ? "没有匹配的题目" : "这个学科还没有题目"}</strong>
            <p>
              {questions.length
                ? "调整搜索、分类、状态或标签筛选后再试。"
                : "可以从手工录入或拍照录入开始。"}
            </p>
          </div>
        {:else}
          {#each pagedEntries as entry (`${entry.kind}-${entry.kind === "group" ? entry.group.groupId : entry.question.id}`)}
            {#if entry.kind === "question"}
              {@render questionRow(entry.question)}
            {:else}
              <article class="question-group" class:expanded={expandedGroups.has(entry.group.groupId)}>
                <button
                  type="button"
                  class="group-main"
                  aria-expanded={expandedGroups.has(entry.group.groupId)}
                  onclick={() => toggleGroup(entry.group.groupId)}
                >
                  <span class="group-mark" aria-hidden="true">▦</span>
                  <span class="group-copy">
                    <strong>{entry.group.title}</strong>
                    <span>
                      {groupTypeLabel(entry.group.groupId)} ·
                      {groupDetails[entry.group.groupId]?.questionCount ??
                        entry.group.questions.length} 题
                      · 已确认 {groupConfirmedCount(entry.group.groupId)} 题
                    </span>
                  </span>
                  <span class="group-chevron" aria-hidden="true">
                    {expandedGroups.has(entry.group.groupId) ? "−" : "+"}
                  </span>
                </button>
                {#if expandedGroups.has(entry.group.groupId)}
                  <div class="group-children">
                    {#each entry.group.questions as question (question.id)}
                      <div class="group-child">
                        {@render questionRow(question, true)}
                        <button
                          type="button"
                          class="text-button group-remove"
                          disabled={groupBusy}
                          onclick={() => openGroupRemove(entry.group.groupId, question)}
                        >移出题组</button>
                      </div>
                    {/each}
                  </div>
                  <div class="group-actions">
                    <button
                      type="button"
                      class="secondary-button compact"
                      onclick={() => openGroupEdit(entry.group.groupId)}
                    >编辑题组</button>
                    <button
                      type="button"
                      class="danger-button compact"
                      onclick={() => openGroupDelete(entry.group.groupId)}
                    >删除题组</button>
                  </div>
                {/if}
              </article>
            {/if}
          {/each}
        {/if}
      </div>

      <footer class="list-foot">
        <span>第 {effectivePage} / {pageCount} 页</span>
        <div class="pager">
          <button type="button" disabled={effectivePage <= 1} onclick={() => pageTo(effectivePage - 1)}>上一页</button>
          <button type="button" disabled={effectivePage >= pageCount} onclick={() => pageTo(effectivePage + 1)}>下一页</button>
        </div>
      </footer>
    </section>

    {#if selected}
      <div class="detail-backdrop" role="presentation" onclick={closeDetail}></div>
      <aside class="detail-panel" aria-label="题目详情">
        <header class="detail-head">
          <div>
            <p class="detail-kicker">{subjectLabel(selected.subject)} · 题目详情</p>
            <h2>#{selected.id}</h2>
          </div>
          <div class="detail-head-actions">
            {#if detailLoading}<span class="mini-spinner" aria-hidden="true"></span>{/if}
            <button
              type="button"
              class="icon-button sheet-close"
              aria-label="关闭详情"
              onclick={closeDetail}
            >×</button>
          </div>
        </header>

        <div class="detail-scroll">
          <div class="detail-status">
            <span class={`status-pill status-${selected.status}`}>{statusLabel(selected.status)}</span>
            <span class="category-pill">{categoryLabel(selected)}</span>
            <span class="type-pill">{questionTypeLabel(selected.questionType)}</span>
            {#if supportsCalculationLayout(selected.questionType) && selected.calculationLayout}
              <span class="calculation-pill">{calculationLayoutLabel(selected.calculationLayout)}</span>
            {/if}
            <span class="revision-pill">修订 {selected.revision}</span>
          </div>

          {#if selected.groupId}
            <div class="group-context">
              <span>题组</span>
              <strong>{selected.groupTitle || `题组 ${selected.groupId}`}</strong>
              {#if selected.groupPosition}
                <em>第 {selected.groupPosition} 题</em>
              {/if}
            </div>
          {/if}

          <div class="question-paper">
            {#if selected.question}
              <p>{selected.question}</p>
            {:else}
              <p class="image-only">这是一道图片题，题干以附件为准。</p>
            {/if}
          </div>

          <div class="answer-grid">
            <div>
              <span>学生答案</span>
              <p>{selected.studentAnswer || "未记录"}</p>
            </div>
            <div>
              <span>标准答案</span>
              <p class:restricted={!selected.correctAnswer}>
                {selected.correctAnswer || "标准答案需进入修正流程查看。"}
              </p>
            </div>
          </div>

          {#if selected.analysis}
            <section class="detail-section">
              <h3>解题思路</h3>
              <p class="solution-copy">{selected.analysis}</p>
            </section>
          {/if}

          {#if selected.methodSteps?.length}
            <section class="detail-section">
              <h3>解题步骤</h3>
              <ol class="method-step-list">
                {#each selected.methodSteps as step}
                  <li>{step}</li>
                {/each}
              </ol>
            </section>
          {/if}

          {#if selected.options?.length}
            <section class="detail-section">
              <h3>选项</h3>
              <div class="option-list">
                {#each selected.options as option}
                  <div
                    class="option-row"
                    class:correct-option={option.isCorrect}
                    class:selected-option={(selected.studentAnswer || "")
                      .split(/[；;,，\s]+/)
                      .includes(option.label)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.text}</span>
                    {#if option.isCorrect}<em>标准答案</em>{/if}
                  </div>
                {/each}
              </div>
            </section>
          {/if}

          {#if selected.parts?.length}
            <section class="detail-section">
              <h3>问题</h3>
              <div class="part-list">
                {#each selected.parts as part, index}
                  <article>
                    <header>
                      <strong>{part.label || `问题 ${index + 1}`}</strong>
                      <span>{answerTypeLabel(part.answerType)}</span>
                    </header>
                    {#if part.prompt}<p>{part.prompt}</p>{/if}
                    <div class="part-answer">
                      <span>作答：{part.studentAnswer || "未记录"}</span>
                      {#if part.acceptedAnswers?.length || part.suggestedAnswer}
                        <span>
                          标准答案：
                          {part.acceptedAnswers?.length
                            ? part.acceptedAnswers.join("；")
                            : part.suggestedAnswer}
                        </span>
                      {/if}
                    </div>
                  </article>
                {/each}
              </div>
            </section>
          {/if}

          {#if questionImages(selected).length}
            <section class="detail-section">
              <h3>{supportsCalculationLayout(selected.questionType) ? "原题图片" : "题目图片"}</h3>
              <div class="attachment-grid">
                {#each questionImages(selected) as attachment, index}
                  <figure>
                    <button
                      type="button"
                      class="image-button"
                      onclick={() => openImagePreview(attachment, `题目图片 ${index + 1}`)}
                    >
                      <img src={attachment.displayUrl || attachment.url} alt={`题目图片 ${index + 1}`} />
                    </button>
                  </figure>
                {/each}
              </div>
            </section>
          {/if}

          {#if calculationImages(selected).length}
            <section class="detail-section">
              <h3>学生演算图片</h3>
              <div class="attachment-grid">
                {#each calculationImages(selected) as attachment, index}
                  <figure>
                    <button
                      type="button"
                      class="image-button"
                      onclick={() => openImagePreview(attachment, `学生演算图片 ${index + 1}`)}
                    >
                      <img src={attachment.displayUrl || attachment.url} alt={`学生演算图片 ${index + 1}`} />
                    </button>
                  </figure>
                {/each}
              </div>
            </section>
          {/if}

          <section class="detail-section">
            <h3>标签</h3>
            {#if selected.tags?.length}
              <div class="detail-tags">
                {#each selected.tags as tag}
                  <span>{tag}</span>
                {/each}
              </div>
            {:else}
              <p class="muted-text">还没有标签。</p>
            {/if}
          </section>

          <section class="detail-section">
            <h3>题目信息</h3>
            <dl class="meta-grid">
              <div><dt>知识点</dt><dd>{selected.knowledgePoint || "未填写"}</dd></div>
              <div><dt>错因</dt><dd>{selected.errorType || "未填写"}</dd></div>
              <div><dt>题型</dt><dd>{TYPE_LABELS[selected.questionType || "general"] || selected.questionType || "通用"}</dd></div>
              <div><dt>附件</dt><dd>{attachmentCount(selected)} 张</dd></div>
              <div><dt>创建</dt><dd>{new Date(selected.createdAt).toLocaleDateString("zh-CN")}</dd></div>
              <div><dt>更新</dt><dd>{new Date(selected.updatedAt).toLocaleDateString("zh-CN")}</dd></div>
            </dl>
          </section>
        </div>

        <footer class="detail-actions">
          <button type="button" class="primary-button compact" onclick={() => requestEdit(selected!)}>
            修正题目
          </button>
          <button type="button" class="secondary-button compact" onclick={() => openTagEditor(selected!)}>
            编辑标签
          </button>
          <button type="button" class="danger-button compact" onclick={() => requestDelete(selected!)}>
            删除
          </button>
        </footer>
      </aside>
    {/if}
  </div>
</section>

{#if editorMode}
  <QuestionEditorDialog
    mode={editorMode}
    subject={subject}
    question={editorQuestion}
    onclose={closeEditor}
    onsaved={handleSaved}
  />
{/if}

{#if scanOpen && subject === "math"}
  <QuestionScanDialog
    {subject}
    onclose={() => (scanOpen = false)}
    onimported={handleImported}
  />
{/if}

{#if tagEditorTarget}
  <QuestionTagEditor
    questionId={tagEditorTarget.id}
    subject={tagEditorTarget.subject}
    initialTags={tagEditorTarget.tags || []}
    onsave={handleTagsSaved}
    onclose={() => (tagEditorTarget = null)}
  />
{/if}

{#if imagePreview}
  <div
    class="image-preview-backdrop"
    role="presentation"
    onclick={() => (imagePreview = null)}
  >
    <div
      class="image-preview"
      role="dialog"
      aria-modal="true"
      aria-label={imagePreview.alt}
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => {
        if (event.key === "Escape") imagePreview = null;
      }}
    >
      <button
        type="button"
        class="icon-button image-preview-close"
        aria-label="关闭图片预览"
        onclick={() => (imagePreview = null)}
      >×</button>
      <img src={imagePreview.src} alt={imagePreview.alt} />
    </div>
  </div>
{/if}

{#if groupEditTarget}
  <div class="confirm-backdrop" role="presentation">
    <div class="confirm-dialog group-dialog" role="dialog" aria-modal="true" aria-labelledby="group-edit-title" tabindex="-1">
      <h2 id="group-edit-title">编辑题组</h2>
      <label class="group-field">
        <span>标题</span>
        <input bind:value={groupEditTitle} maxlength="200" />
      </label>
      <label class="group-field">
        <span>类型</span>
        <select bind:value={groupEditType}>
          {#each Object.entries(QUESTION_GROUP_TYPE_LABELS) as [value, label]}
            <option {value}>{label}</option>
          {/each}
        </select>
      </label>
      {#if groupError}<p class="confirm-error" role="alert">{groupError}</p>{/if}
      <div class="confirm-actions">
        <button type="button" class="secondary-button compact" disabled={groupBusy} onclick={closeGroupEdit}>取消</button>
        <button type="button" class="primary-button compact" disabled={groupBusy} onclick={saveGroupEdit}>
          {groupBusy ? "保存中…" : "保存"}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if groupDeleteTarget}
  <div class="confirm-backdrop" role="presentation">
    <div class="confirm-dialog danger-dialog" role="dialog" aria-modal="true" aria-labelledby="group-delete-title" tabindex="-1">
      <h2 id="group-delete-title">删除题组？</h2>
      <p class="delete-summary">{groupDeleteTarget.title}</p>
      <p class="delete-warning">
        只删除题组组织关系，组内 {groupDeleteTarget.questionCount} 道题会保留在题库中。
      </p>
      {#if groupError}<p class="confirm-error" role="alert">{groupError}</p>{/if}
      <div class="confirm-actions">
        <button type="button" class="secondary-button compact" disabled={groupBusy} onclick={() => (groupDeleteTarget = null)}>保留题组</button>
        <button type="button" class="danger-button compact" disabled={groupBusy} onclick={confirmGroupDelete}>
          {groupBusy ? "删除中…" : "删除题组"}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if groupRemoveTarget}
  <div class="confirm-backdrop" role="presentation">
    <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="group-remove-title" tabindex="-1">
      <h2 id="group-remove-title">移出这道题？</h2>
      <p class="delete-summary">#{groupRemoveTarget.question.id} · {groupRemoveTarget.question.question || "图片题"}</p>
      <p class="delete-warning">题目会保留在题库中，只解除与当前题组的关系。</p>
      {#if groupError}<p class="confirm-error" role="alert">{groupError}</p>{/if}
      <div class="confirm-actions">
        <button type="button" class="secondary-button compact" disabled={groupBusy} onclick={() => (groupRemoveTarget = null)}>取消</button>
        <button type="button" class="primary-button compact" disabled={groupBusy} onclick={confirmGroupRemove}>
          {groupBusy ? "处理中…" : "移出题组"}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if editConfirmTarget}
  <div class="confirm-backdrop" role="presentation">
    <section class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-confirm-title">
      <div class="confirm-mark" aria-hidden="true">✎</div>
      <h2 id="edit-confirm-title">进入修正流程？</h2>
      <p>
        题目 #{editConfirmTarget.id} 的可编辑内容会通过一次性会话读取，读取后会话立即失效。
        保存时使用幂等键，关键内容变化会按规则重置掌握进度。
      </p>
      <div class="confirm-actions">
        <button type="button" class="secondary-button compact" onclick={() => (editConfirmTarget = null)}>取消</button>
        <button type="button" class="primary-button compact" onclick={confirmEdit}>继续修正</button>
      </div>
    </section>
  </div>
{/if}

{#if deleteTarget}
  <div class="confirm-backdrop" role="presentation">
    <section class="confirm-dialog danger-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
      <div class="confirm-mark danger" aria-hidden="true">!</div>
      <h2 id="delete-confirm-title">删除这道题？</h2>
      <p class="delete-summary">
        #{deleteTarget.id} · {deleteTarget.question || "图片题"}
      </p>
      {#if attachmentCount(deleteTarget)}
        <p class="delete-warning">
          这道题有 {attachmentCount(deleteTarget)} 张图片，删除题目时附件会一并删除，无法恢复。
        </p>
      {:else}
        <p class="delete-warning">删除后无法恢复。</p>
      {/if}
      {#if deleteError}<p class="confirm-error" role="alert">{deleteError}</p>{/if}
      <div class="confirm-actions">
        <button type="button" class="secondary-button compact" disabled={deleteBusy} onclick={() => (deleteTarget = null)}>保留题目</button>
        <button type="button" class="danger-button compact" disabled={deleteBusy} onclick={confirmDelete}>
          {deleteBusy ? "删除中…" : "确认删除"}
        </button>
      </div>
    </section>
  </div>
{/if}

<style>
  .bank-page {
    display: flex;
    width: min(100%, 1180px);
    height: calc(100dvh - 154px);
    min-height: 580px;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
    margin: 0 auto;
  }

  .page-head {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
  }

  .crumb {
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .crumb span {
    padding: 0 4px;
    opacity: 0.5;
  }

  .head-row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
  }

  .head-row h1 {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.7rem, 2.6vw, 2.25rem);
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .head-row p {
    margin: 3px 0 0;
    color: var(--ink-soft);
    font-size: 0.8rem;
  }

  .head-actions {
    display: flex;
    flex: none;
    gap: 8px;
  }

  .head-actions .primary-button,
  .head-actions .secondary-button {
    min-height: 40px;
    padding: 0 16px;
    font-size: 0.84rem;
  }

  .scan-entry:disabled {
    border-color: var(--line);
    color: var(--ink-placeholder);
    background: var(--paper-deep);
    cursor: not-allowed;
    opacity: 1;
  }

  .action-mark {
    font-size: 0.95rem;
    line-height: 1;
  }

  .action-mark.camera {
    width: 13px;
    height: 10px;
    border: 1.5px solid currentColor;
    border-radius: 4px;
  }

  .page-notice {
    flex: none;
    margin: 0;
    padding: 9px 12px;
    border: 1px solid rgba(67, 169, 111, 0.2);
    border-radius: var(--radius-sm);
    color: var(--success-ink);
    background: var(--success-pale);
    font-size: 0.78rem;
  }

  .subject-tabs {
    display: flex;
    flex: none;
    gap: 7px;
    width: fit-content;
    padding: 4px;
    border-radius: var(--radius-pill);
    background: var(--paper-deep);
  }

  .subject-tab {
    display: inline-flex;
    min-height: 36px;
    align-items: center;
    gap: 7px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .subject-tab.active {
    color: var(--ink);
    background: #fff;
    box-shadow: var(--shadow-sm);
    font-weight: 700;
  }

  .subject-tab.unavailable {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .subject-tab strong {
    font-weight: 700;
  }

  .subject-tab span:last-child {
    color: var(--ink-soft);
    font-size: 0.66rem;
  }

  .subject-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
  }

  .dot-math { background: var(--math); }
  .dot-chinese { background: var(--chinese); }
  .dot-english { background: var(--english); }

  .bank-grid {
    display: grid;
    min-height: 0;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) minmax(340px, 0.75fr);
    gap: 14px;
  }

  .list-column {
    display: flex;
    min-height: 0;
    flex-direction: column;
    gap: 9px;
    overflow: hidden;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--card);
  }

  .filter-bar {
    display: grid;
    grid-template-columns: minmax(160px, 1fr) auto auto auto;
    align-items: center;
    gap: 8px;
  }

  .search-field {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 7px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    background: #fff;
  }

  .search-icon {
    position: relative;
    flex: none;
    width: 13px;
    height: 13px;
    border: 1.5px solid var(--ink-placeholder);
    border-radius: 50%;
  }

  .search-icon::after {
    position: absolute;
    right: -4px;
    bottom: -2px;
    width: 5px;
    height: 1.5px;
    background: var(--ink-placeholder);
    content: "";
    transform: rotate(45deg);
  }

  .search-field input {
    width: 100%;
    min-height: 34px;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-size: 0.78rem;
  }

  .category-switch {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-pill);
    background: var(--paper-deep);
  }

  .category-switch button {
    min-height: 30px;
    padding: 0 9px;
    border: 0;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.7rem;
    cursor: pointer;
  }

  .category-switch button.active {
    color: var(--ink);
    background: #fff;
    font-weight: 700;
  }

  .select-field select {
    min-height: 34px;
    max-width: 112px;
    padding: 0 24px 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background:
      linear-gradient(45deg, transparent 50%, var(--ink-soft) 50%) calc(100% - 13px) 14px / 5px 5px no-repeat,
      linear-gradient(135deg, var(--ink-soft) 50%, transparent 50%) calc(100% - 8px) 14px / 5px 5px no-repeat,
      #fff;
    font-size: 0.72rem;
    appearance: none;
  }

  .tag-filter-wrap {
    position: relative;
  }

  .tag-filter-button {
    display: inline-flex;
    min-height: 34px;
    max-width: 150px;
    align-items: center;
    gap: 5px;
    padding: 0 11px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: #fff;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .tag-filter-button.active {
    border-color: rgba(31, 111, 166, 0.25);
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .tag-filter-button strong {
    overflow: hidden;
    max-width: 86px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-popover {
    position: absolute;
    z-index: 8;
    top: calc(100% + 5px);
    right: 0;
    display: flex;
    width: 230px;
    max-height: 320px;
    flex-direction: column;
    gap: 7px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--card);
    box-shadow: var(--shadow-lg);
  }

  .tag-popover header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.75rem;
  }

  .tag-popover header span {
    color: var(--ink-soft);
    font-size: 0.65rem;
  }

  .tag-popover input {
    min-height: 32px;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    font-size: 0.75rem;
  }

  .tag-option-list {
    display: flex;
    min-height: 50px;
    flex-direction: column;
    overflow-y: auto;
  }

  .tag-option-list button {
    display: flex;
    min-height: 31px;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 6px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    text-align: left;
    font-size: 0.73rem;
    cursor: pointer;
  }

  .tag-option-list button:hover {
    background: var(--math-pale);
  }

  .tag-option-list button em {
    color: var(--ink-soft);
    font-style: normal;
    font-size: 0.65rem;
  }

  .tag-option-list p {
    margin: 8px 4px;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .popover-error {
    color: #a34a3b !important;
  }

  .active-filter {
    display: inline-flex;
    width: fit-content;
    align-items: center;
    gap: 5px;
    padding: 3px 5px 3px 9px;
    border-radius: var(--radius-pill);
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.68rem;
  }

  .active-filter button {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    color: var(--math-ink);
    background: transparent;
    cursor: pointer;
  }

  .list-meta {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .question-list {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 7px;
    overflow-y: auto;
    padding-right: 3px;
  }

  .question-row {
    flex: none;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
    transition: border-color 160ms ease;
  }

  .question-row.selected {
    border-color: rgba(31, 111, 166, 0.28);
    background: linear-gradient(90deg, var(--math-pale), #fffdf9 42%);
  }

  .row-main {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 5px;
    padding: 10px;
    border: 0;
    border-radius: inherit;
    color: var(--ink);
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .row-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.65rem;
  }

  .row-top strong {
    color: var(--ink);
    font-family: var(--latin);
    font-size: 0.72rem;
  }

  .row-top time {
    margin-left: auto;
    font-size: 0.62rem;
  }

  .status-pill,
  .category-pill,
  .revision-pill {
    display: inline-flex;
    min-height: 20px;
    align-items: center;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 0.63rem;
    font-weight: 600;
  }

  .status-new { color: var(--math-ink); background: var(--math-pale); }
  .status-practicing { color: var(--success-ink); background: var(--success-pale); }
  .status-relearning { color: #a06a14; background: var(--notice-pale); }
  .status-mastered { color: var(--ink-soft); background: var(--paper-deep); }

  .category-pill {
    color: var(--ink-soft);
    background: var(--paper-deep);
  }

  .revision-pill {
    color: var(--ink-soft);
    background: #fff;
    border: 1px solid var(--line);
  }

  .attachment-count {
    color: var(--ink-soft);
    font-size: 0.62rem;
  }

  .row-question {
    display: -webkit-box;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: 0.82rem;
    line-height: 1.48;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .row-bottom {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .row-knowledge {
    color: var(--ink-soft);
    font-size: 0.67rem;
  }

  .row-tags {
    display: flex;
    min-width: 0;
    flex-wrap: wrap;
    gap: 3px;
  }

  .row-tags em {
    padding: 1px 5px;
    border-radius: 4px;
    color: var(--ink-soft);
    background: #f4f6f8;
    font-style: normal;
    font-size: 0.62rem;
  }

  .list-state {
    display: flex;
    min-height: 180px;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 18px;
    color: var(--ink-soft);
    text-align: center;
  }

  .list-state strong {
    color: var(--ink);
    font-size: 0.9rem;
  }

  .list-state p {
    max-width: 320px;
    margin: 0;
    font-size: 0.76rem;
  }

  .error-state strong {
    color: #a34a3b;
  }

  .spinner,
  .mini-spinner {
    border-radius: 50%;
    animation: spin 0.85s linear infinite;
  }

  .spinner {
    width: 28px;
    height: 28px;
    border: 3px solid var(--math-pale);
    border-top-color: var(--math-ink);
  }

  .mini-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--math-pale);
    border-top-color: var(--math-ink);
  }

  .list-foot {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .pager {
    display: flex;
    gap: 4px;
  }

  .pager button {
    min-height: 29px;
    padding: 0 9px;
    border: 1px solid var(--line);
    border-radius: 999px;
    color: var(--ink-soft);
    background: #fff;
    font-size: 0.68rem;
    cursor: pointer;
  }

  .pager button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .detail-backdrop {
    display: none;
  }

  .detail-panel {
    display: flex;
    min-height: 0;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--card);
  }

  .detail-head {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px 9px;
    border-bottom: 1px solid var(--line);
  }

  .detail-kicker {
    margin: 0 0 2px;
    color: var(--ink-soft);
    font-size: 0.67rem;
    font-weight: 600;
    letter-spacing: 0.07em;
  }

  .detail-head h2 {
    margin: 0;
    font-family: var(--latin);
    font-size: 1.25rem;
    font-weight: 700;
  }

  .detail-head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .icon-button {
    width: 32px;
    height: 32px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: #fff;
    font-size: 0.95rem;
    cursor: pointer;
  }

  .sheet-close {
    display: none;
  }

  .detail-scroll {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    overflow-y: auto;
    padding: 11px 16px 16px;
  }

  .detail-status {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .question-paper {
    padding: 12px;
    border: 1px solid rgba(180, 101, 28, 0.13);
    border-radius: var(--radius-md);
    background:
      linear-gradient(180deg, transparent 25px, rgba(180, 101, 28, 0.08) 26px, transparent 27px) 0 0 / 100% 26px,
      #fffcf5;
  }

  .question-paper p {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    font-size: 0.88rem;
    line-height: 1.6;
  }

  .image-only {
    color: var(--ink-soft);
    font-size: 0.8rem !important;
    font-style: italic;
  }

  .answer-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .answer-grid > div {
    min-width: 0;
    padding: 9px 10px;
    border-radius: var(--radius-sm);
    background: var(--paper-deep);
  }

  .answer-grid span {
    color: var(--ink-soft);
    font-size: 0.67rem;
    font-weight: 600;
  }

  .answer-grid p {
    margin: 2px 0 0;
    overflow-wrap: anywhere;
    font-size: 0.78rem;
    line-height: 1.5;
  }

  .restricted {
    color: var(--ink-soft);
    font-size: 0.72rem !important;
  }

  .detail-section h3 {
    margin: 0 0 6px;
    font-size: 0.8rem;
  }

  .solution-copy {
    margin: 0;
    color: var(--ink);
    font-size: 0.76rem;
    line-height: 1.6;
    white-space: pre-wrap;
  }

  .method-step-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin: 0;
    padding-left: 1.4rem;
    color: var(--ink);
    font-size: 0.74rem;
    line-height: 1.55;
  }

  .method-step-list li::marker {
    color: var(--ink-soft);
    font-weight: 700;
  }

  .part-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .part-list article {
    padding: 8px 9px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #fffdf9;
  }

  .part-list header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .part-list header strong {
    font-size: 0.73rem;
  }

  .part-list header span {
    color: var(--ink-soft);
    font-size: 0.62rem;
  }

  .part-list p {
    margin: 3px 0 0;
    overflow-wrap: anywhere;
    font-size: 0.74rem;
  }

  .part-answer {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 4px;
    color: var(--ink-soft);
    font-size: 0.67rem;
  }

  .attachment-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
    gap: 6px;
  }

  .attachment-grid figure {
    aspect-ratio: 4 / 3;
    overflow: hidden;
    margin: 0;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--paper-deep);
  }

  .attachment-grid img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .detail-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .detail-tags span {
    padding: 2px 7px;
    border: 1px solid var(--line);
    border-radius: 5px;
    color: var(--ink-soft);
    background: #fff;
    font-size: 0.67rem;
  }

  .muted-text {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.73rem;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px 12px;
    margin: 0;
  }

  .meta-grid div {
    display: flex;
    min-width: 0;
    gap: 6px;
    font-size: 0.7rem;
  }

  .meta-grid dt {
    flex: none;
    color: var(--ink-soft);
  }

  .meta-grid dd {
    min-width: 0;
    overflow: hidden;
    margin: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .detail-actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: 7px;
    padding: 10px 16px 13px;
    border-top: 1px solid var(--line);
  }

  .danger-button {
    display: inline-flex;
    min-height: 38px;
    align-items: center;
    justify-content: center;
    padding: 0 15px;
    border: 1px solid rgba(240, 138, 116, 0.28);
    border-radius: var(--radius-pill);
    color: #9d4534;
    background: #fff8f6;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .danger-button:hover {
    background: var(--error-pale);
  }

  .danger-button:disabled {
    opacity: 0.5;
    cursor: wait;
  }

  .compact {
    min-height: 35px;
    padding: 0 12px;
    font-size: 0.78rem;
  }

  .confirm-backdrop {
    position: fixed;
    z-index: 120;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(24, 31, 28, 0.4);
  }

  .confirm-dialog {
    width: min(100%, 430px);
    padding: 22px;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 24px 60px rgba(24, 31, 28, 0.26);
  }

  .confirm-mark {
    display: grid;
    width: 34px;
    height: 34px;
    place-items: center;
    margin-bottom: 10px;
    border-radius: 999px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-weight: 800;
  }

  .confirm-mark.danger {
    color: #9d4534;
    background: var(--error-pale);
  }

  .confirm-dialog h2 {
    margin: 0;
    font-family: var(--display);
    font-size: 1.18rem;
    font-weight: 600;
  }

  .confirm-dialog p {
    margin: 7px 0 0;
    color: var(--ink-soft);
    font-size: 0.8rem;
    line-height: 1.6;
  }

  .delete-summary {
    display: -webkit-box;
    overflow: hidden;
    padding: 8px 9px;
    border-radius: var(--radius-sm);
    color: var(--ink) !important;
    background: var(--paper-deep);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .delete-warning {
    color: #9d4534 !important;
    font-size: 0.76rem !important;
  }

  .confirm-error {
    color: #9d4534 !important;
  }

  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 7px;
    margin-top: 16px;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 900px) {
    .bank-page {
      width: min(100%, 620px);
      height: calc(100dvh - 110px);
      min-height: 520px;
    }

    .bank-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .head-row {
      align-items: flex-start;
      flex-direction: column;
      gap: 10px;
    }

    .head-actions {
      width: 100%;
    }

    .head-actions button {
      flex: 1;
    }

    .subject-tabs {
      width: 100%;
      overflow-x: auto;
    }

    .subject-tab {
      flex: 1;
      justify-content: center;
      white-space: nowrap;
    }

    .filter-bar {
      display: flex;
      flex-wrap: wrap;
    }

    .search-field {
      flex: 1 1 100%;
    }

    .select-field {
      display: flex;
    }

    .category-switch,
    .tag-filter-wrap {
      justify-self: auto;
    }

    .detail-backdrop {
      position: fixed;
      z-index: 70;
      inset: 0;
      display: block;
      background: rgba(24, 31, 28, 0.34);
    }

    .detail-panel {
      position: fixed;
      z-index: 72;
      right: 0;
      bottom: 0;
      left: 0;
      max-height: 90dvh;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
      box-shadow: 0 -18px 50px rgba(24, 31, 28, 0.18);
    }

    .sheet-close {
      display: block;
    }

    .detail-scroll {
      max-height: calc(90dvh - 126px);
    }
  }

  @media (max-width: 620px) {
    .bank-page {
      width: 100%;
      height: calc(100dvh - 118px);
    }

    .head-row h1 {
      font-size: 1.75rem;
    }

    .subject-tabs {
      gap: 4px;
    }

    .subject-tab {
      padding: 0 9px;
      font-size: 0.73rem;
    }

    .list-column {
      padding: 9px;
    }

    .filter-bar {
      grid-template-columns: minmax(0, 1fr);
    }

    .category-switch,
    .tag-filter-wrap {
      grid-row: auto;
      justify-self: start;
    }

    .tag-popover {
      right: auto;
      left: 0;
      width: min(260px, calc(100vw - 50px));
    }

    .answer-grid {
      grid-template-columns: 1fr;
    }

    .detail-actions .primary-button,
    .detail-actions .secondary-button,
    .detail-actions .danger-button {
      flex: 1;
      padding-right: 8px;
      padding-left: 8px;
    }

    .confirm-backdrop {
      place-items: end stretch;
      padding: 0;
    }

    .confirm-dialog {
      width: 100%;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    }
  }

  .type-pill,
  .calculation-pill {
    display: inline-flex;
    align-items: center;
    min-height: 22px;
    padding: 0 8px;
    border-radius: var(--radius-pill);
    font-size: 0.68rem;
    font-style: normal;
    font-weight: 700;
    white-space: nowrap;
  }

  .type-pill {
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .calculation-pill {
    color: var(--ink-soft);
    background: var(--paper-deep);
  }

  .question-group {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .question-group.expanded {
    border-color: color-mix(in srgb, var(--math) 42%, var(--line));
  }

  .group-main {
    display: grid;
    width: 100%;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 11px 12px;
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .group-mark {
    display: grid;
    width: 30px;
    height: 30px;
    place-items: center;
    border-radius: 8px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 0.9rem;
  }

  .group-copy {
    display: grid;
    min-width: 0;
    gap: 2px;
  }

  .group-copy strong {
    overflow: hidden;
    font-size: 0.86rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .group-copy span {
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .group-chevron {
    color: var(--ink-soft);
    font-size: 1rem;
  }

  .group-child {
    display: grid;
    gap: 5px;
  }

  .group-remove {
    justify-self: end;
    min-height: 28px;
    font-size: 0.7rem;
  }

  .group-children {
    display: grid;
    gap: 7px;
    padding: 0 8px 9px 28px;
  }

  .group-actions {
    display: flex;
    justify-content: flex-end;
    gap: 7px;
    padding: 0 10px 10px;
  }

  .question-row.is-group-child {
    border-left: 2px solid color-mix(in srgb, var(--math) 38%, var(--line));
  }

  .group-context {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.74rem;
  }

  .group-context strong {
    color: var(--ink);
  }

  .group-context em {
    margin-left: auto;
    font-style: normal;
  }

  .option-list {
    display: grid;
    gap: 6px;
  }

  .option-row {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    font-size: 0.8rem;
  }

  .option-row.selected-option {
    border-color: var(--math);
    background: var(--math-pale);
  }

  .option-row strong {
    color: var(--math-ink);
  }

  .option-row em {
    grid-column: 2;
    color: var(--success-ink);
    font-size: 0.68rem;
    font-style: normal;
    font-weight: 700;
  }

  .option-row.correct-option {
    border-color: color-mix(in srgb, var(--success) 40%, var(--line));
    background: var(--success-pale);
  }

  .image-button {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: inherit;
    background: transparent;
    cursor: zoom-in;
  }

  .image-preview-backdrop {
    position: fixed;
    z-index: 120;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    background: rgba(24, 31, 28, 0.72);
  }

  .image-preview {
    position: relative;
    display: grid;
    max-width: min(96vw, 1100px);
    max-height: 92dvh;
    margin: 0;
    place-items: center;
  }

  .image-preview img {
    display: block;
    max-width: 100%;
    max-height: 88dvh;
    object-fit: contain;
    border-radius: var(--radius-md);
    background: var(--card);
  }

  .image-preview-close {
    position: absolute;
    top: -42px;
    right: 0;
    color: #fff;
    background: rgba(255, 255, 255, 0.16);
  }

  .group-dialog {
    display: grid;
    gap: 12px;
  }

  .group-field {
    display: grid;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.76rem;
  }

  .group-field input,
  .group-field select {
    width: 100%;
    min-height: 40px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: var(--card);
  }

  @media (max-width: 620px) {
    .group-children {
      padding-left: 8px;
    }

    .image-preview-backdrop {
      padding: 12px;
    }
  }
</style>

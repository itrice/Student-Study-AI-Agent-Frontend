<script lang="ts">
  import { onMount } from "svelte";
  import QuestionImageManager from "./QuestionImageManager.svelte";
  import {
    ANSWER_TYPES,
    CALCULATION_LAYOUTS,
    QUESTION_TYPES,
    createIdempotencyKey,
    createMistake,
    getEditableMistake,
    requestEditSession,
    updateMistake,
    normalizedCalculationLayout,
    supportsCalculationLayout,
    type AnswerType,
    type CalculationLayout,
    type EditableMistake,
    type QuestionAttachment,
    type QuestionPart,
    type QuestionPartInput,
    type QuestionOption,
    type QuestionRecord,
    type QuestionSubject,
    type QuestionType,
    type UpdateMistakePayload
  } from "../question-bank";
  import {
    MAX_QUESTION_TAGS,
    isDuplicateTag,
    listQuestionTags,
    normalizeTagName,
    setQuestionTags,
    validateTagName,
    type TagSummary
  } from "../question-tags";

  interface Props {
    mode: "create" | "edit";
    question?: QuestionRecord | null;
    onclose: () => void;
    onsaved: (result: {
      id: number;
      changedFields?: string[];
      learningReset?: boolean;
      revision?: number;
      notice?: string;
      subject?: QuestionSubject;
    }) => void;
  }

  let { mode, question = null, onclose, onsaved }: Props = $props();

  type EditablePart = Omit<QuestionPartInput, "acceptedAnswers"> & {
    key: string;
    acceptedAnswersText: string;
  };
  type EditableOption = {
    key: string;
    label: string;
    text: string;
  };

  let loading = $state(false);
  let loadError = $state("");
  let expired = $state(false);
  let submitting = $state(false);
  let formError = $state("");
  let saveNotice = $state("");
  let saveResult = $state<{
    changedFields: string[];
    learningReset: boolean;
    revision?: number;
  } | null>(null);

  let subject = $state<QuestionSubject | "">(
    mode === "edit" ? (question?.subject ?? "") : ""
  );
  let questionType = $state<QuestionType>("general");
  let calculationLayout = $state<CalculationLayout | null>(null);
  let questionText = $state("");
  let studentAnswer = $state("");
  let correctAnswer = $state("");
  let analysis = $state("");
  let knowledgePoint = $state("");
  let errorType = $state("");
  let attachments = $state<QuestionAttachment[]>([]);
  let persistedIds = $state<number[]>([]);
  let parts = $state<EditablePart[]>([]);
  let options = $state<EditableOption[]>([]);
  let tags = $state<string[]>([]);
  let tagDraft = $state("");
  let tagSuggestions = $state<TagSummary[]>([]);
  let original = $state<EditableMistake | null>(null);
  let idempotencyKey = $state("");
  let tokenExpiresAt = $state("");

  let typeOptions = $derived(
    subject && subject !== "math"
      ? QUESTION_TYPES.filter((item) => item.value === "general")
      : QUESTION_TYPES
  );
  let isChoice = $derived(
    questionType === "single_choice" || questionType === "multiple_choice"
  );
  let isCalculation = $derived(supportsCalculationLayout(questionType));

  function newPart(index: number): EditablePart {
    return {
      key: `part-${Date.now()}-${index}`,
      partNo: index + 1,
      label: `（${index + 1}）`,
      prompt: "",
      studentAnswer: "",
      acceptedAnswersText: "",
      answerType: "auto"
    };
  }

  function optionLabel(index: number) {
    return String.fromCharCode(65 + (index % 26));
  }

  function newOption(index: number): EditableOption {
    return {
      key: `option-${Date.now()}-${index}`,
      label: optionLabel(index),
      text: ""
    };
  }

  function ensureOptions() {
    if (options.length) return;
    options = Array.from({ length: 4 }, (_, index) => newOption(index));
  }

  function changeQuestionType(next: QuestionType) {
    questionType = next;
    if (!supportsCalculationLayout(next)) calculationLayout = null;
    if (next === "single_choice" || next === "multiple_choice") ensureOptions();
  }

  function addOption() {
    if (options.length >= 12) {
      formError = "选项最多 12 个";
      return;
    }
    options = [...options, newOption(options.length)];
  }

  function removeOption(index: number) {
    options = options.filter((_, optionIndex) => optionIndex !== index);
    formError = "";
  }

  function partAnswersText(part: QuestionPart) {
    const accepted = (part as QuestionPart & { acceptedAnswers?: string[] })
      .acceptedAnswers;
    if (Array.isArray(accepted) && accepted.length) return accepted.join("\n");
    return part.suggestedAnswer || "";
  }

  function fillFromEdit(data: EditableMistake) {
    subject = data.subject;
    questionType = (data.questionType || "general") as QuestionType;
    calculationLayout = data.calculationLayout || null;
    questionText = data.question || "";
    studentAnswer = data.studentAnswer || "";
    correctAnswer = data.correctAnswer || "";
    analysis = data.analysis || "";
    knowledgePoint = data.knowledgePoint || "";
    errorType = data.errorType || "";
    attachments = [...(data.attachments || [])];
    persistedIds = attachments.map((item) => item.id);
    parts = (data.parts || []).map((part, index) => ({
      key: `edit-part-${part.id ?? index}-${index}`,
      partNo: part.partNo ?? index + 1,
      label: part.label || "",
      prompt: part.prompt || "",
      studentAnswer: part.studentAnswer || "",
      acceptedAnswersText: partAnswersText(part)
        .split(/\n|；|;/)
        .map((value) => value.trim())
        .filter(Boolean)
        .join("\n"),
      answerType: (part.answerType || "auto") as AnswerType
    }));
    options = (data.options || []).map((option, index) => ({
      key: `edit-option-${option.id ?? index}-${index}`,
      label: option.label || optionLabel(index),
      text: option.text || ""
    }));
    tags = [...(data.tags || [])];
  }

  async function loadEditSession() {
    if (!question || loading) return;
    loading = true;
    loadError = "";
    expired = false;
    try {
      const session = await requestEditSession(question.id);
      tokenExpiresAt = session.expiresAt;
      const data = await getEditableMistake(question.id, session.token);
      original = data;
      fillFromEdit(data);
      idempotencyKey = createIdempotencyKey();
    } catch (cause) {
      const failure = cause as { status?: number; message?: string };
      const message = failure.message || "读取题目失败";
      if (
        failure.status === 401 ||
        failure.status === 403 ||
        failure.status === 410 ||
        /token|expired|会话|过期/i.test(message)
      ) {
        expired = true;
        loadError = "编辑会话已过期，请重新申请后继续。";
      } else {
        loadError = message;
      }
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    if (mode === "edit") void loadEditSession();
  });

  $effect(() => {
    const value = tagDraft;
    const currentSubject = subject;
    if (!currentSubject || !value.trim() || tags.length >= MAX_QUESTION_TAGS) {
      tagSuggestions = [];
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await listQuestionTags(currentSubject, value, 8, controller.signal);
        tagSuggestions = data.tags.filter((tag) => !isDuplicateTag(tags, tag.name));
      } catch {
        tagSuggestions = [];
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  });

  function addTag(value: string) {
    formError = "";
    const problem = validateTagName(value);
    if (problem) {
      formError = problem;
      return;
    }
    if (tags.length >= MAX_QUESTION_TAGS) {
      formError = `最多 ${MAX_QUESTION_TAGS} 个标签`;
      return;
    }
    const name = normalizeTagName(value);
    if (isDuplicateTag(tags, name)) {
      formError = "这个标签已经添加了";
      return;
    }
    tags = [...tags, name];
    tagDraft = "";
    tagSuggestions = [];
  }

  function handleTagKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addTag(tagDraft);
  }

  function removeTag(name: string) {
    tags = tags.filter((tag) => tag !== name);
  }

  function addPart() {
    if (parts.length >= 20) {
      formError = "小问最多 20 个";
      return;
    }
    parts = [...parts, newPart(parts.length)];
  }

  function removePart(index: number) {
    parts = parts.filter((_, partIndex) => partIndex !== index);
    formError = "";
  }

  function validate() {
    if (!subject) return "请先选择学科";
    if (isCalculation && !calculationLayout) return "计算题需要选择计算形式";
    if (!questionText.trim() && attachments.length === 0) {
      return "题目文字和图片至少填写一项";
    }
    if (!correctAnswer.trim() && parts.length === 0) {
      return "正确答案和小问至少填写一项";
    }
    if (parts.length > 20) return "小问最多 20 个";
    for (const [index, part] of parts.entries()) {
      const answers = part.acceptedAnswersText
        .split(/\n|；|;/)
        .map((value) => value.trim())
        .filter(Boolean);
      if (!answers.length) return `第 ${index + 1} 个小问需要填写标准答案`;
    }
    if (attachments.length > 6) return "题目图片最多 6 张";
    if (isChoice && (!original || choiceOptionsChanged())) {
      return "后端选择题选项保存接口尚未提供，当前不能保存选择题";
    }
    return "";
  }

  function normalizedParts(): QuestionPartInput[] {
    return parts.map((part, index) => ({
      partNo: index + 1,
      label: (part.label || "").trim(),
      prompt: part.prompt.trim(),
      studentAnswer: part.studentAnswer.trim(),
      acceptedAnswers: part.acceptedAnswersText
        .split(/\n|；|;/)
        .map((value) => value.trim())
        .filter(Boolean),
      answerType: part.answerType
    }));
  }

  function normalizedOptions(): QuestionOption[] {
    return options
      .filter((option) => option.label.trim() || option.text.trim())
      .map((option, index) => ({
        position: index + 1,
        label: option.label.trim() || optionLabel(index),
        text: option.text.trim()
      }));
  }

  function choiceOptionsChanged() {
    if (!original) return true;
    const originalOptions = (original.options || []).map((option, index) => ({
      position: option.position ?? index + 1,
      label: option.label || optionLabel(index),
      text: option.text || ""
    }));
    return (
      JSON.stringify(normalizedOptions()) !== JSON.stringify(originalOptions)
    );
  }

  function originalParts(data: EditableMistake): QuestionPartInput[] {
    return (data.parts || []).map((part, index) => ({
      partNo: part.partNo ?? index + 1,
      label: part.label || "",
      prompt: part.prompt || "",
      studentAnswer: part.studentAnswer || "",
      acceptedAnswers: partAnswersText(part)
        .split(/\n|；|;/)
        .map((value) => value.trim())
        .filter(Boolean),
      answerType: (part.answerType || "auto") as AnswerType
    }));
  }

  function buildUpdatePayload(): UpdateMistakePayload {
    if (!original) return {};
    const payload: UpdateMistakePayload = {};
    const data = original;
    if (questionText !== (data.question || "")) payload.question = questionText;
    if (studentAnswer !== (data.studentAnswer || "")) payload.studentAnswer = studentAnswer;
    if (correctAnswer !== (data.correctAnswer || "")) payload.correctAnswer = correctAnswer;
    if (analysis !== (data.analysis || "")) payload.analysis = analysis;
    if (knowledgePoint !== (data.knowledgePoint || "")) payload.knowledgePoint = knowledgePoint;
    if (errorType !== (data.errorType || "")) payload.errorType = errorType;
    if (questionType !== ((data.questionType || "general") as QuestionType)) {
      payload.questionType = questionType;
    }
    if (normalizedCalculationLayout(questionType, calculationLayout) !==
        normalizedCalculationLayout(
          (data.questionType || "general") as QuestionType,
          data.calculationLayout
        )) {
      payload.calculationLayout = normalizedCalculationLayout(
        questionType,
        calculationLayout
      );
    }
    const nextAttachmentIds = attachments.map((item) => item.id);
    const previousAttachmentIds = (data.attachments || []).map((item) => item.id);
    if (JSON.stringify(nextAttachmentIds) !== JSON.stringify(previousAttachmentIds)) {
      payload.attachmentIds = nextAttachmentIds;
    }
    if (JSON.stringify(normalizedParts()) !== JSON.stringify(originalParts(data))) {
      payload.parts = normalizedParts();
    }
    if (Object.keys(payload).length) {
      payload.subject = subject as QuestionSubject;
    }
    return payload;
  }

  async function saveNew() {
    const validation = validate();
    if (validation) {
      formError = validation;
      return;
    }
    if (!subject) return;
    submitting = true;
    formError = "";
    try {
      const payload = {
        subject,
        questionType,
        calculationLayout: normalizedCalculationLayout(
          questionType,
          calculationLayout
        ),
        question: questionText.trim(),
        studentAnswer: studentAnswer.trim(),
        correctAnswer: correctAnswer.trim(),
        analysis: analysis.trim(),
        knowledgePoint: knowledgePoint.trim(),
        errorType: errorType.trim(),
        attachmentIds: attachments.map((item) => item.id),
        parts: parts.length ? normalizedParts() : undefined
      };
      let created = await createMistake(payload);
      let notice = "";
      if (tags.length) {
        try {
          created = await setQuestionTags<QuestionRecord>(created.id, tags);
        } catch {
          notice = "题目已创建，但标签保存失败，可在详情中重试。";
        }
      }
      onsaved({ id: created.id, notice, subject: subject || undefined });
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      formError =
        failure.message ||
        (failure.status === 400
          ? "题目信息不符合要求，请检查必填项"
          : "保存失败，请检查网络后重试");
    } finally {
      submitting = false;
    }
  }

  async function saveEdit() {
    if (!question || !original) return;
    const payload = buildUpdatePayload();
    const tagsChanged = JSON.stringify([...tags].sort()) !== JSON.stringify([...(original.tags || [])].sort());
    if (!Object.keys(payload).length && !tagsChanged) {
      formError = "没有需要保存的修改";
      return;
    }
    const validation = validate();
    if (validation) {
      formError = validation;
      return;
    }
    submitting = true;
    formError = "";
    saveNotice = "";
    try {
      let changedFields: string[] = [];
      let learningReset = false;
      let revision = original.revision;
      if (Object.keys(payload).length) {
        const result = await updateMistake(question.id, payload, idempotencyKey);
        changedFields = result.changedFields || [];
        learningReset = result.learningReset;
        revision = result.revision;
      }
      if (tagsChanged) {
        try {
          await setQuestionTags(question.id, tags);
          changedFields = [...changedFields, "标签"];
        } catch {
          saveNotice = "内容已保存，但标签更新失败，可在详情中重试。";
        }
      }
      saveResult = { changedFields, learningReset, revision };
      onsaved({
        id: question.id,
        changedFields,
        learningReset,
        revision,
        subject: question.subject
      });
    } catch (cause) {
      const failure = cause as { status?: number; message?: string; code?: string };
      const message = failure.message || "保存失败，请稍后重试";
      if (
        failure.status === 409 &&
        /token|session|expired|会话|过期/i.test(message)
      ) {
        expired = true;
        formError = "编辑会话已过期，请重新申请后继续。";
      } else if (failure.status === 409) {
        formError = "题目已在别处被修改，请刷新后重新进入修正流程。";
      } else if (
        failure.status === 401 ||
        failure.status === 403 ||
        failure.status === 410
      ) {
        expired = true;
        formError = "编辑会话已过期，请重新申请后继续。";
      } else {
        formError = message;
      }
    } finally {
      submitting = false;
    }
  }

  function submit() {
    if (submitting || saveResult) return;
    if (mode === "create") void saveNew();
    else void saveEdit();
  }

  function fieldLabel(value: string) {
    return (
      {
        question: "题干",
        studentAnswer: "学生答案",
        correctAnswer: "正确答案",
        analysis: "解析",
        knowledgePoint: "知识点",
        curriculumPointId: "知识点目录",
        curriculumStatus: "知识点归类状态",
        errorType: "错因",
        questionType: "题型",
        calculationLayout: "计算形式",
        attachments: "附件",
        attachmentIds: "附件",
        parts: "小问",
        options: "选项"
      } as Record<string, string>
    )[value] || value;
  }
</script>

<div class="editor-backdrop" role="presentation">
  <section
    class="editor-dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="question-editor-title"
  >
    <header class="editor-head">
      <div>
        <p class="editor-kicker">{mode === "create" ? "手工录入" : "修正题目"}</p>
        <h2 id="question-editor-title">
          {mode === "create"
            ? "新建题目"
            : subject
              ? `${subject === "math" ? "数学" : subject === "chinese" ? "语文" : "英语"}题目修正`
              : "题目修正"}
        </h2>
      </div>
      <button
        type="button"
        class="icon-button"
        aria-label="关闭"
        disabled={submitting}
        onclick={onclose}
      >×</button>
    </header>

    <div class="editor-body">
      {#if loading}
        <div class="state-panel">
          <span class="spinner" aria-hidden="true"></span>
          <strong>正在读取可编辑内容…</strong>
          <p>编辑会话只读取一次，读取后立即失效。</p>
        </div>
      {:else if loadError}
        <div class="state-panel error-state">
          <strong>{expired ? "编辑会话已过期" : "无法进入修正流程"}</strong>
          <p>{loadError}</p>
          <button type="button" class="secondary-button" onclick={loadEditSession}>
            重新申请编辑会话
          </button>
        </div>
      {:else if saveResult}
        <div class="save-result">
          <span class="result-mark" aria-hidden="true">✓</span>
          <div>
            <h3>修改已保存</h3>
            <p>
              {saveResult.changedFields.length
                ? `变更：${saveResult.changedFields.map(fieldLabel).join("、")}`
                : "没有字段变更"}
            </p>
            <p>
              {saveResult.learningReset
                ? "关键内容发生变化，掌握进度已按规则重置。"
                : "掌握进度未重置。"}
              {saveResult.revision ? ` 当前修订号 ${saveResult.revision}。` : ""}
            </p>
            {#if saveNotice}<p>{saveNotice}</p>{/if}
          </div>
        </div>
      {:else}
        {#if mode === "create"}
          <div class="subject-picker">
            <label for="editor-subject">学科 <span>必选</span></label>
            <div class="subject-options" role="radiogroup" aria-label="选择题库学科">
              {#each [
                ["math", "数学"],
                ["chinese", "语文"],
                ["english", "英语"]
              ] as [value, label]}
                <button
                  type="button"
                  class:active={subject === value}
                  role="radio"
                  aria-checked={subject === value}
                  onclick={() => {
                    subject = value as QuestionSubject;
                    if (subject !== "math") changeQuestionType("general");
                  }}
                >{label}</button>
              {/each}
            </div>
            <p>学科由本次录入显式确定，创建后不能修改。</p>
          </div>
        {:else}
          <div class="subject-readonly">
            <span>学科</span>
            <strong>{subject === "math" ? "数学" : subject === "chinese" ? "语文" : "英语"}</strong>
            <small>学科不可修改</small>
          </div>
        {/if}

        <div class="field-row two">
          <label class="field">
            <span>题型</span>
            <select
              value={questionType}
              onchange={(event) =>
                changeQuestionType(event.currentTarget.value as QuestionType)}
            >
              {#each typeOptions as option}
                <option value={option.value}>{option.label}</option>
              {/each}
            </select>
          </label>
          <label class="field">
            <span>知识点</span>
            <input bind:value={knowledgePoint} maxlength="100" placeholder="如：百分数" />
          </label>
        </div>

        {#if isCalculation}
          <label class="field">
            <span>计算形式 <em>必选</em></span>
            <select
              value={calculationLayout ?? ""}
              onchange={(event) =>
                calculationLayout =
                  (event.currentTarget.value as CalculationLayout) || null}
            >
              <option value="">请选择横式、竖式或脱式</option>
              {#each CALCULATION_LAYOUTS as layout}
                <option value={layout.value}>{layout.label}</option>
              {/each}
            </select>
          </label>
        {/if}

        <div class="field-row two">
          <label class="field">
            <span>错因</span>
            <input bind:value={errorType} maxlength="100" placeholder="如：单位“1”找错" />
          </label>
          <div class="field field-hint">
            <span>录入提示</span>
            <p>题干和图片至少一项；正确答案和小问至少一项。</p>
          </div>
        </div>

        <label class="field">
          <span>{isCalculation ? "算式" : questionType === "word_problem" ? "完整题干" : "题干"}</span>
          <textarea
            bind:value={questionText}
            rows="3"
            maxlength="3000"
            placeholder={isCalculation ? "输入算式摘要" : "输入完整题目，长文本会自动换行"}
          ></textarea>
          <small>{questionText.length} / 3000</small>
        </label>

        <div class="field-row two">
          <label class="field">
            <span>{isCalculation ? "学生最终答案" : "学生答案"}</span>
            <textarea bind:value={studentAnswer} rows="2" maxlength="1000"></textarea>
          </label>
          <label class="field">
            <span>{isCalculation ? "正确最终答案" : "正确答案"}</span>
            <textarea
              bind:value={correctAnswer}
              rows="2"
              maxlength="1000"
              placeholder="等价答案可用中文分号分隔"
            ></textarea>
          </label>
        </div>

        <label class="field">
          <span>解析</span>
          <textarea bind:value={analysis} rows="3" maxlength="3000"></textarea>
        </label>

        {#if isChoice}
          <section class="form-section">
            <header>
              <div>
                <h3>选项</h3>
                <p>选项独立保存，不拼接进题干。</p>
              </div>
              <button
                type="button"
                class="secondary-button compact"
                disabled={submitting || options.length >= 12}
                onclick={addOption}
              >添加选项</button>
            </header>
            <div class="option-editor-list">
              {#each options as option, index (option.key)}
                <div class="option-editor-row">
                  <label class="field option-label">
                    <span>标号</span>
                    <input
                      bind:value={option.label}
                      maxlength="8"
                      aria-label={`第 ${index + 1} 个选项标号`}
                    />
                  </label>
                  <label class="field">
                    <span>选项内容</span>
                    <input
                      bind:value={option.text}
                      maxlength="500"
                      aria-label={`选项 ${option.label || index + 1}`}
                    />
                  </label>
                  <button
                    type="button"
                    class="text-danger option-remove"
                    disabled={submitting}
                    onclick={() => removeOption(index)}
                  >删除</button>
                </div>
              {/each}
            </div>
            <p class="parts-empty">
              正确答案填写选项标号{questionType === "multiple_choice" ? "，多个答案用分号分隔" : "，单选只能填写一个"}。
            </p>
          </section>
        {/if}

        <section class="form-section">
          <header>
            <div>
              <h3>{questionType === "fill_blank" ? "空位" : "小问"}</h3>
              <p>
                {questionType === "fill_blank"
                  ? "每个空位单独填写提示、学生答案和标准答案。"
                  : "可添加多个小问，每行填写一个可接受的标准答案。"}
              </p>
            </div>
            <button
              type="button"
              class="secondary-button compact"
              disabled={submitting || parts.length >= 20}
              onclick={addPart}
            >{questionType === "fill_blank" ? "添加空位" : "添加小问"}</button>
          </header>

          {#if parts.length}
            <div class="parts-list">
              {#each parts as part, index (part.key)}
                <article class="part-card">
                  <header>
                    <strong>{questionType === "fill_blank" ? "第" : "小问"} {index + 1}{questionType === "fill_blank" ? "空" : ""}</strong>
                    <button
                      type="button"
                      class="text-danger"
                      disabled={submitting}
                      onclick={() => removePart(index)}
                    >删除</button>
                  </header>
                  <div class="field-row three">
                    <label class="field">
                      <span>名称</span>
                      <input bind:value={part.label} maxlength="50" placeholder="（1）" />
                    </label>
                    <label class="field">
                      <span>答案类型</span>
                      <select bind:value={part.answerType}>
                        {#each ANSWER_TYPES as option}
                          <option value={option.value}>{option.label}</option>
                        {/each}
                      </select>
                    </label>
                    <label class="field">
                      <span>学生答案</span>
                      <input bind:value={part.studentAnswer} maxlength="1000" />
                    </label>
                  </div>
                  <label class="field">
                    <span>提示 / 小问题干</span>
                    <textarea bind:value={part.prompt} rows="2" maxlength="2000"></textarea>
                  </label>
                  <label class="field">
                    <span>标准答案</span>
                    <textarea
                      bind:value={part.acceptedAnswersText}
                      rows="2"
                      placeholder="每行一个可接受答案"
                    ></textarea>
                  </label>
                </article>
              {/each}
            </div>
          {:else}
            <p class="parts-empty">还没有小问。只有正确答案时可以不添加。</p>
          {/if}
        </section>

        <section class="form-section">
          <header>
            <div>
              <h3>题目图片</h3>
              <p>上传后可裁剪；删除会立即同步当前附件列表。</p>
            </div>
          </header>
          <QuestionImageManager
            {attachments}
            {persistedIds}
            disabled={submitting}
            onchange={(next) => {
              attachments = next;
              formError = "";
            }}
            onerror={(message) => (formError = message)}
          />
        </section>

        <section class="form-section">
          <header>
            <div>
              <h3>标签</h3>
              <p>最多 10 个，每个不超过 20 个字；保存后同步列表和标签数量。</p>
            </div>
          </header>
          {#if tags.length}
            <div class="tag-chip-list">
              {#each tags as tag}
                <span class="tag-chip">
                  {tag}
                  <button
                    type="button"
                    aria-label={`移除标签 ${tag}`}
                    onclick={() => removeTag(tag)}
                  >×</button>
                </span>
              {/each}
            </div>
          {/if}
          <div class="tag-input-wrap">
            <input
              bind:value={tagDraft}
              type="text"
              placeholder={subject ? "输入标签后回车添加" : "请先选择学科"}
              disabled={!subject || tags.length >= MAX_QUESTION_TAGS}
              onkeydown={handleTagKeydown}
            />
            {#if tagSuggestions.length}
              <div class="tag-suggestions">
                {#each tagSuggestions as suggestion}
                  <button type="button" onclick={() => addTag(suggestion.name)}>
                    <span>{suggestion.name}</span>
                    <small>{suggestion.questionCount}</small>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </section>

        {#if formError}
          <p class="form-error" role="alert">{formError}</p>
        {/if}
        {#if saveNotice}
          <p class="form-notice">{saveNotice}</p>
        {/if}
      {/if}
    </div>

    <footer class="editor-foot">
      {#if saveResult}
        <button type="button" class="primary-button" onclick={onclose}>完成</button>
      {:else if !loading}
        <span class="footer-note">
          {mode === "edit" && tokenExpiresAt
            ? "编辑内容读取后会话即失效，保存使用幂等键。"
            : "保存成功后通过题目列表刷新反馈。"}
        </span>
        <button
          type="button"
          class="secondary-button"
          disabled={submitting}
          onclick={onclose}
        >取消</button>
        <button
          type="button"
          class="primary-button"
          disabled={submitting || Boolean(loadError)}
          onclick={submit}
        >
          {submitting ? "保存中…" : mode === "create" ? "创建题目" : "保存修改"}
        </button>
      {/if}
    </footer>
  </section>
</div>

<style>
  .editor-backdrop {
    position: fixed;
    z-index: 100;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(24, 31, 28, 0.4);
  }

  .editor-dialog {
    display: flex;
    width: min(100%, 880px);
    max-height: 94dvh;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 28px 70px rgba(24, 31, 28, 0.28);
  }

  .editor-head {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 20px 12px;
    border-bottom: 1px solid var(--line);
  }

  .editor-kicker {
    margin: 0 0 2px;
    color: var(--ink-soft);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.1em;
  }

  .editor-head h2 {
    margin: 0;
    font-family: var(--display);
    font-size: 1.35rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .icon-button {
    flex: none;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 1rem;
    cursor: pointer;
  }

  .editor-body {
    display: flex;
    min-height: 0;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    padding: 14px 20px 18px;
  }

  .subject-picker {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .subject-picker label {
    font-size: 0.82rem;
    font-weight: 700;
  }

  .subject-picker label span {
    color: #a34a3b;
    font-size: 0.7rem;
  }

  .subject-options {
    display: flex;
    gap: 6px;
  }

  .subject-options button {
    min-height: 34px;
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: #fff;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .subject-options button.active {
    border-color: rgba(31, 111, 166, 0.28);
    color: var(--math-ink);
    background: var(--math-pale);
    font-weight: 700;
  }

  .subject-picker p {
    flex-basis: 100%;
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .subject-readonly {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 11px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
    font-size: 0.82rem;
  }

  .subject-readonly strong {
    color: var(--ink);
  }

  .subject-readonly small {
    margin-left: auto;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .field-row {
    display: grid;
    gap: 12px;
  }

  .field-row.two {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .field-row.three {
    grid-template-columns: 0.7fr 0.8fr 1.2fr;
  }

  .field {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .field > span {
    color: var(--ink-soft);
    font-size: 0.76rem;
    font-weight: 600;
  }

  .field input,
  .field select,
  .field textarea {
    width: 100%;
    min-height: 38px;
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: #fff;
    font-size: 0.85rem;
    resize: vertical;
  }

  .field select {
    appearance: none;
    padding-right: 30px;
    background-image:
      linear-gradient(45deg, transparent 50%, var(--ink-soft) 50%),
      linear-gradient(135deg, var(--ink-soft) 50%, transparent 50%);
    background-position:
      calc(100% - 16px) 16px,
      calc(100% - 11px) 16px;
    background-size: 5px 5px, 5px 5px;
    background-repeat: no-repeat;
  }

  .field input:focus,
  .field select:focus,
  .field textarea:focus {
    border-color: rgba(31, 111, 166, 0.45);
    outline: 3px solid rgba(143, 208, 255, 0.22);
    outline-offset: 1px;
  }

  .field small {
    align-self: flex-end;
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .field-hint p {
    min-height: 38px;
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.75rem;
  }

  .form-section {
    display: flex;
    flex-direction: column;
    gap: 9px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }

  .form-section > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .form-section h3 {
    margin: 0;
    font-size: 0.94rem;
  }

  .form-section header p {
    margin: 1px 0 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .option-editor-list {
    display: grid;
    gap: 8px;
  }

  .option-editor-row {
    display: grid;
    grid-template-columns: 80px minmax(0, 1fr) auto;
    align-items: end;
    gap: 8px;
  }

  .option-label {
    max-width: 80px;
  }

  .option-remove {
    min-height: 42px;
    padding: 0 8px;
  }

  .parts-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .parts-empty {
    margin: 0;
    padding: 10px;
    border: 1px dashed var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    font-size: 0.75rem;
    text-align: center;
  }

  .part-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .part-card header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .part-card header strong {
    font-size: 0.8rem;
  }

  .text-danger {
    padding: 2px 4px;
    border: 0;
    color: #a34a3b;
    background: transparent;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .tag-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .tag-chip {
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    gap: 4px;
    padding: 3px 6px 3px 9px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--ink);
    background: var(--paper-deep);
    font-size: 0.74rem;
  }

  .tag-chip button {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--ink-soft);
    background: transparent;
    cursor: pointer;
  }

  .tag-input-wrap {
    position: relative;
  }

  .tag-input-wrap input {
    width: 100%;
    min-height: 38px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: #fff;
  }

  .tag-suggestions {
    position: absolute;
    z-index: 2;
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    max-height: 200px;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    background: var(--card);
    box-shadow: var(--shadow-md);
  }

  .tag-suggestions button {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 9px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    text-align: left;
    cursor: pointer;
  }

  .tag-suggestions button:hover {
    background: var(--math-pale);
  }

  .tag-suggestions small {
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .form-error,
  .form-notice {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    font-size: 0.76rem;
  }

  .form-error {
    color: #a34a3b;
    background: var(--error-pale);
  }

  .form-notice {
    color: var(--math-ink);
    background: var(--math-pale);
  }

  .state-panel {
    display: flex;
    min-height: 300px;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 6px;
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: #fffdf9;
  }

  .state-panel strong {
    font-size: 0.95rem;
  }

  .state-panel p {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.78rem;
  }

  .spinner {
    width: 24px;
    height: 24px;
    margin-bottom: 6px;
    border: 3px solid var(--math-pale);
    border-top-color: var(--math-ink);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .save-result {
    display: flex;
    gap: 12px;
    padding: 18px;
    border: 1px solid rgba(67, 169, 111, 0.24);
    border-radius: var(--radius-md);
    background: var(--success-pale);
  }

  .result-mark {
    display: grid;
    flex: none;
    width: 30px;
    height: 30px;
    place-items: center;
    border-radius: 999px;
    color: #fff;
    background: var(--success);
    font-weight: 800;
  }

  .save-result h3 {
    margin: 0;
    color: var(--success-ink);
    font-size: 0.94rem;
  }

  .save-result p {
    margin: 3px 0 0;
    color: var(--success-ink);
    font-size: 0.77rem;
  }

  .editor-foot {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 20px 16px;
    border-top: 1px solid var(--line);
  }

  .footer-note {
    min-width: 0;
    flex: 1;
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .compact {
    min-height: 34px;
    padding: 0 12px;
    font-size: 0.78rem;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 720px) {
    .editor-backdrop {
      place-items: end stretch;
      padding: 0;
    }

    .editor-dialog {
      width: 100%;
      max-height: 94dvh;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    }

    .field-row.two,
    .field-row.three {
      grid-template-columns: 1fr;
    }

    .option-editor-row {
      grid-template-columns: 70px minmax(0, 1fr) auto;
    }

    .editor-body {
      padding: 12px 14px 16px;
    }

    .editor-head,
    .editor-foot {
      padding-right: 14px;
      padding-left: 14px;
    }

    .footer-note {
      display: none;
    }

    .editor-foot button {
      flex: 1;
    }

    .subject-picker {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>

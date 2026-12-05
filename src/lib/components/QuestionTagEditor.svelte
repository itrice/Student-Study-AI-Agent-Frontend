<script lang="ts">
  import { tick, untrack } from "svelte";
  import {
    MAX_QUESTION_TAGS,
    MAX_TAG_LENGTH,
    isDuplicateTag,
    listQuestionTags,
    setQuestionTags,
    validateTagName,
    type QuestionSubject,
    type TagSummary
  } from "../question-tags";

  interface Props {
    questionId: number;
    subject: QuestionSubject;
    initialTags: string[];
    onsave: (tags: string[]) => void;
    onclose: () => void;
  }

  let { questionId, subject, initialTags, onsave, onclose }: Props = $props();

  let tags = $state<string[]>(untrack(() => [...initialTags]));
  let draft = $state("");
  let suggestions = $state<TagSummary[]>([]);
  let saving = $state(false);
  let error = $state("");
  let inputEl = $state<HTMLInputElement | null>(null);

  let remaining = $derived(MAX_QUESTION_TAGS - tags.length);

  $effect(() => {
    const value = draft;
    if (!value.trim() || tags.length >= MAX_QUESTION_TAGS) {
      suggestions = [];
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await listQuestionTags(subject, value, 8, controller.signal);
        suggestions = data.tags.filter((tag) => !isDuplicateTag(tags, tag.name));
      } catch {
        suggestions = [];
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  });

  $effect(() => {
    void tick().then(() => inputEl?.focus());
  });

  function addTag(value: string) {
    error = "";
    const problem = validateTagName(value);
    if (problem) {
      error = problem;
      return;
    }
    if (tags.length >= MAX_QUESTION_TAGS) {
      error = `最多 ${MAX_QUESTION_TAGS} 个标签`;
      return;
    }
    const name = value.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (isDuplicateTag(tags, name)) {
      error = "这个标签已经添加了";
      return;
    }
    tags = [...tags, name];
    draft = "";
    suggestions = [];
  }

  function removeTag(name: string) {
    tags = tags.filter((tag) => tag !== name);
    error = "";
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addTag(draft);
  }

  async function save() {
    if (saving) return;
    saving = true;
    error = "";
    try {
      await setQuestionTags(questionId, tags);
      onsave([...tags]);
    } catch (cause) {
      const failure = cause as { status?: number; message?: string };
      error =
        failure.status === 404
          ? "题目不存在，可能已被删除"
          : failure.status === 400
            ? failure.message || "标签格式不正确"
            : "保存失败，请检查网络后重试";
    } finally {
      saving = false;
    }
  }
</script>

<div class="tag-editor-backdrop" role="presentation">
  <div
    class="tag-editor"
    role="dialog"
    aria-modal="true"
    aria-labelledby="tag-editor-title"
  >
    <header>
      <h2 id="tag-editor-title">编辑标签</h2>
      <button type="button" aria-label="关闭" onclick={onclose}>×</button>
    </header>

    <div class="tag-editor-body">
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
      {:else}
        <p class="tag-empty">还没有标签</p>
      {/if}

      <div class="tag-input-wrap">
        <input
          bind:this={inputEl}
          bind:value={draft}
          type="text"
          placeholder={remaining > 0 ? "输入标签后回车添加" : "标签已达上限"}
          disabled={remaining <= 0}
          onkeydown={handleKeydown}
          aria-label="新增标签"
        />
        {#if suggestions.length}
          <div class="tag-suggestions">
            {#each suggestions as suggestion}
              <button type="button" onclick={() => addTag(suggestion.name)}>
                <span>{suggestion.name}</span>
                <span class="count">{suggestion.questionCount}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <p class="tag-count">
        {tags.length} / {MAX_QUESTION_TAGS}　单个标签不超过 {MAX_TAG_LENGTH} 个字
      </p>

      {#if error}
        <p class="tag-error" role="alert">{error}</p>
      {/if}
    </div>

    <footer>
      <button class="secondary-button" type="button" onclick={onclose}>
        取消
      </button>
      <button
        class="primary-button"
        type="button"
        disabled={saving}
        onclick={save}
      >
        {saving ? "保存中…" : "保存"}
      </button>
    </footer>
  </div>
</div>

<style>
  .tag-editor-backdrop {
    position: fixed;
    z-index: 90;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    background: rgba(47, 53, 48, 0.28);
  }

  .tag-editor {
    display: flex;
    width: min(100%, 460px);
    max-height: min(78dvh, 620px);
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 24px 60px rgba(31, 41, 36, 0.2);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: 16px 18px 10px;
  }

  header h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
  }

  header button {
    width: 32px;
    height: 32px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink-soft);
    background: var(--card);
    font-size: 1.05rem;
    cursor: pointer;
  }

  .tag-editor-body {
    display: flex;
    min-height: 0;
    flex-direction: column;
    gap: 12px;
    overflow-y: auto;
    padding: 0 18px 12px;
  }

  .tag-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .tag-chip {
    display: inline-flex;
    max-width: 100%;
    overflow-wrap: anywhere;
    align-items: center;
    gap: 4px;
    padding: 3px 6px 3px 9px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--ink);
    background: var(--paper-deep);
    font-size: 0.76rem;
  }

  .tag-chip button {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.8rem;
    line-height: 1;
    cursor: pointer;
  }

  .tag-chip button:hover {
    color: var(--error);
    background: var(--error-pale);
  }

  .tag-empty {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.8rem;
  }

  .tag-input-wrap {
    position: relative;
    display: grid;
  }

  .tag-input-wrap input {
    min-height: 40px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: #fff;
  }

  .tag-input-wrap input:focus {
    border-color: var(--math);
    outline: none;
  }

  .tag-suggestions {
    position: absolute;
    z-index: 2;
    top: calc(100% + 4px);
    right: 0;
    left: 0;
    max-height: 220px;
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

  .tag-suggestions span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-suggestions .count {
    flex: none;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .tag-count {
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.72rem;
  }

  .tag-error {
    margin: 0;
    padding: 7px 10px;
    border-radius: 6px;
    color: var(--error);
    background: var(--error-pale);
    font-size: 0.76rem;
  }

  footer {
    display: flex;
    flex: none;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 18px 16px;
    border-top: 1px solid var(--line);
  }

  @media (max-width: 620px) {
    .tag-editor-backdrop {
      place-items: end stretch;
      padding: 0;
    }

    .tag-editor {
      width: 100%;
      max-height: 82dvh;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    }
  }
</style>

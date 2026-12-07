<script lang="ts">
  import QuestionCropDialog from "./QuestionCropDialog.svelte";
  import {
    deleteAttachment,
    uploadQuestionImage,
    type QuestionAttachment
  } from "../question-bank";

  interface Props {
    attachments: QuestionAttachment[];
    persistedIds?: number[];
    max?: number;
    disabled?: boolean;
    onchange: (attachments: QuestionAttachment[]) => void;
    onerror?: (message: string) => void;
  }

  let {
    attachments,
    persistedIds = [],
    max = 6,
    disabled = false,
    onchange,
    onerror
  }: Props = $props();

  let inputEl = $state<HTMLInputElement | null>(null);
  let uploading = $state(false);
  let removingId = $state<number | null>(null);
  let error = $state("");
  let cropTarget = $state<QuestionAttachment | null>(null);

  const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

  let remaining = $derived(Math.max(0, max - attachments.length));

  function report(message: string) {
    error = message;
    onerror?.(message);
  }

  function displayUrl(attachment: QuestionAttachment) {
    return attachment.displayUrl || attachment.url;
  }

  function requestFile() {
    if (disabled || uploading || remaining <= 0) return;
    inputEl?.click();
  }

  async function handleFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = "";
    if (!files.length) return;
    if (files.length > remaining) {
      report(`最多还能添加 ${remaining} 张图片`);
      return;
    }
    const total = attachments.reduce((sum, item) => sum + item.byteSize, 0);
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        report("仅支持 JPG、PNG 或 WebP 图片");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        report("单张图片不能超过 8 MB");
        return;
      }
      if (total + file.size > 30 * 1024 * 1024) {
        report("题目图片合计不能超过 30 MB");
        return;
      }
    }

    uploading = true;
    error = "";
    try {
      const uploaded: QuestionAttachment[] = [];
      for (const file of files) {
        uploaded.push(await uploadQuestionImage(file, "question"));
      }
      onchange([...attachments, ...uploaded]);
      cropTarget = uploaded[0] || null;
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "图片上传失败，请重试");
    } finally {
      uploading = false;
    }
  }

  async function removeAttachment(attachment: QuestionAttachment) {
    if (disabled || removingId !== null) return;
    const persisted = persistedIds.includes(attachment.id);
    if (!persisted) {
      removingId = attachment.id;
      try {
        await deleteAttachment(attachment.id);
      } catch (cause) {
        report(cause instanceof Error ? cause.message : "图片删除失败，请重试");
        removingId = null;
        return;
      }
      removingId = null;
    }
    onchange(attachments.filter((item) => item.id !== attachment.id));
  }

  async function openCrop(attachment: QuestionAttachment) {
    if (disabled) return;
    cropTarget = attachment;
    error = "";
  }
</script>

<div class="image-manager">
  <div class="image-grid">
    {#each attachments as attachment, index}
      <figure class="image-card">
        <button
          type="button"
          class="image-preview"
          onclick={() => openCrop(attachment)}
          aria-label={`裁剪第 ${index + 1} 张图片`}
          disabled={disabled}
        >
          <img src={displayUrl(attachment)} alt={`题目图片 ${index + 1}`} />
          {#if attachment.hasCrop}<span class="crop-badge">已裁剪</span>{/if}
        </button>
        <figcaption>
          <span>{attachment.width} × {attachment.height}</span>
          <button
            type="button"
            class="remove-image"
            aria-label={`删除第 ${index + 1} 张图片`}
            disabled={disabled || removingId === attachment.id}
            onclick={() => removeAttachment(attachment)}
          >
            {removingId === attachment.id ? "删除中…" : "删除"}
          </button>
        </figcaption>
      </figure>
    {/each}

    {#if attachments.length < max}
      <button
        type="button"
        class="add-image"
        disabled={disabled || uploading}
        onclick={requestFile}
      >
        <span class="add-icon" aria-hidden="true">+</span>
        <span>{uploading ? "上传中…" : "添加图片"}</span>
        <small>JPG / PNG / WebP</small>
      </button>
    {/if}
  </div>

  <p class="image-hint">
    可添加 {max} 张，单张不超过 8 MB，合计不超过 30 MB。点击图片可裁剪。
  </p>

  {#if error}
    <p class="manager-error" role="alert">{error}</p>
  {/if}
</div>

<input
  bind:this={inputEl}
  class="visually-hidden"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  multiple
  onchange={handleFiles}
/>

{#if cropTarget}
  <QuestionCropDialog
    attachment={cropTarget}
    allowRestore
    oncancel={() => (cropTarget = null)}
    onsaved={(updated) => {
      onchange(
        attachments.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      cropTarget = null;
    }}
    onrestore={(updated) => {
      onchange(
        attachments.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      cropTarget = null;
    }}
  />
{/if}

<style>
  .image-manager {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .image-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
    gap: 10px;
  }

  .image-card {
    min-width: 0;
    overflow: hidden;
    margin: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--paper-deep);
  }

  .image-preview {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: #eef2f6;
    cursor: zoom-in;
  }

  .image-preview img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .image-preview:disabled {
    cursor: default;
  }

  .crop-badge {
    position: absolute;
    right: 6px;
    bottom: 6px;
    padding: 2px 7px;
    border-radius: 999px;
    color: #fff;
    background: rgba(31, 111, 166, 0.86);
    font-size: 0.67rem;
  }

  figcaption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    color: var(--ink-soft);
    font-size: 0.68rem;
  }

  .remove-image {
    flex: none;
    padding: 2px 4px;
    border: 0;
    color: var(--ink-soft);
    background: transparent;
    font-size: 0.68rem;
    cursor: pointer;
  }

  .remove-image:hover {
    color: #a34a3b;
  }

  .add-image {
    display: flex;
    min-height: 130px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border: 1px dashed var(--line-strong);
    border-radius: var(--radius-md);
    color: var(--ink-soft);
    background: #fffdf9;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .add-image:hover {
    border-color: var(--math-ink);
    color: var(--math-ink);
  }

  .add-image:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .add-icon {
    display: grid;
    width: 30px;
    height: 30px;
    place-items: center;
    margin-bottom: 2px;
    border-radius: 999px;
    color: var(--math-ink);
    background: var(--math-pale);
    font-size: 1.2rem;
    line-height: 1;
  }

  .add-image small {
    color: var(--ink-placeholder);
    font-size: 0.65rem;
  }

  .image-hint,
  .manager-error {
    margin: 0;
    font-size: 0.74rem;
  }

  .image-hint {
    color: var(--ink-soft);
  }

  .manager-error {
    padding: 7px 10px;
    border-radius: var(--radius-sm);
    color: #a34a3b;
    background: var(--error-pale);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  @media (max-width: 620px) {
    .image-grid {
      grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    }
  }
</style>

<script lang="ts">
  import { tick } from "svelte";
  import {
    deleteAttachment,
    resetAttachmentCrop,
    saveAttachmentCrop,
    uploadQuestionImage,
    type CropMeta,
    type QuestionAttachment,
    type ScanRegion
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
  let cropImageEl = $state<HTMLImageElement | null>(null);
  let cropRegion = $state<ScanRegion>({ x: 0.08, y: 0.08, width: 0.84, height: 0.84 });
  let cropBusy = $state(false);
  let cropImageSize = $state({ width: 0, height: 0 });
  let cropDrag = $state<{
    type: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    region: ScanRegion;
  } | null>(null);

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
    cropBusy = false;
    const sourceWidth = attachment.crop?.sourceWidth || attachment.width;
    const sourceHeight = attachment.crop?.sourceHeight || attachment.height;
    cropImageSize = { width: sourceWidth, height: sourceHeight };
    cropRegion = attachment.crop
      ? {
          x: attachment.crop.x / sourceWidth,
          y: attachment.crop.y / sourceHeight,
          width: attachment.crop.width / sourceWidth,
          height: attachment.crop.height / sourceHeight
        }
      : { x: 0.08, y: 0.08, width: 0.84, height: 0.84 };
    cropDrag = null;
    await tick();
    if (cropImageEl?.complete) {
      cropImageSize = {
        width: cropImageEl.naturalWidth,
        height: cropImageEl.naturalHeight
      };
    }
  }

  function handleCropImageLoad() {
    if (!cropImageEl) return;
    cropImageSize = {
      width: cropImageEl.naturalWidth,
      height: cropImageEl.naturalHeight
    };
  }

  function startCropDrag(
    event: PointerEvent,
    type: "move" | "nw" | "ne" | "sw" | "se"
  ) {
    if (cropBusy) return;
    event.preventDefault();
    event.stopPropagation();
    cropDrag = {
      type,
      startX: event.clientX,
      startY: event.clientY,
      region: { ...cropRegion }
    };
  }

  function moveCrop(event: PointerEvent) {
    const drag = cropDrag;
    const wrapper = cropImageEl?.parentElement;
    if (!drag || !wrapper) return;
    event.preventDefault();
    const bounds = wrapper.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dx = (event.clientX - drag.startX) / bounds.width;
    const dy = (event.clientY - drag.startY) / bounds.height;
    const start = drag.region;
    const minWidth = Math.min(0.2, 24 / bounds.width);
    const minHeight = Math.min(0.2, 24 / bounds.height);
    let left = start.x;
    let top = start.y;
    let right = start.x + start.width;
    let bottom = start.y + start.height;
    if (drag.type === "move") {
      left = Math.min(1 - start.width, Math.max(0, start.x + dx));
      top = Math.min(1 - start.height, Math.max(0, start.y + dy));
      right = left + start.width;
      bottom = top + start.height;
    } else {
      if (drag.type.includes("w")) {
        left = Math.min(right - minWidth, Math.max(0, start.x + dx));
      }
      if (drag.type.includes("e")) {
        right = Math.max(left + minWidth, Math.min(1, start.x + start.width + dx));
      }
      if (drag.type.includes("n")) {
        top = Math.min(bottom - minHeight, Math.max(0, start.y + dy));
      }
      if (drag.type.includes("s")) {
        bottom = Math.max(top + minHeight, Math.min(1, start.y + start.height + dy));
      }
    }
    cropRegion = {
      x: left,
      y: top,
      width: Math.max(minWidth, right - left),
      height: Math.max(minHeight, bottom - top)
    };
  }

  function endCropDrag() {
    cropDrag = null;
  }

  async function applyCrop() {
    if (!cropTarget || !cropImageEl || cropBusy) return;
    const sourceWidth = cropImageEl.naturalWidth || cropImageSize.width;
    const sourceHeight = cropImageEl.naturalHeight || cropImageSize.height;
    const x = Math.max(0, Math.round(cropRegion.x * sourceWidth));
    const y = Math.max(0, Math.round(cropRegion.y * sourceHeight));
    const width = Math.max(1, Math.min(sourceWidth - x, Math.round(cropRegion.width * sourceWidth)));
    const height = Math.max(
      1,
      Math.min(sourceHeight - y, Math.round(cropRegion.height * sourceHeight))
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      report("浏览器无法完成裁剪，请重试");
      return;
    }
    context.drawImage(cropImageEl, x, y, width, height, 0, 0, width, height);

    cropBusy = true;
    error = "";
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!blob) throw new Error("裁剪图片生成失败");
      const meta: CropMeta = {
        x,
        y,
        width,
        height,
        rotation: 0,
        sourceWidth,
        sourceHeight
      };
      const updated = await saveAttachmentCrop(cropTarget.id, blob, meta);
      onchange(
        attachments.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      cropTarget = null;
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "裁剪保存失败，请重试");
    } finally {
      cropBusy = false;
    }
  }

  async function restoreCrop() {
    if (!cropTarget || cropBusy) return;
    cropBusy = true;
    error = "";
    try {
      const updated = await resetAttachmentCrop(cropTarget.id);
      onchange(
        attachments.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      cropTarget = null;
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "恢复原图失败，请重试");
    } finally {
      cropBusy = false;
    }
  }
</script>

<svelte:window onpointermove={moveCrop} onpointerup={endCropDrag} />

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
  <div class="crop-backdrop" role="presentation">
    <section class="crop-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-title">
      <header>
        <div>
          <h2 id="crop-title">裁剪图片</h2>
          <p>拖动裁剪框调整范围，保存后题目会使用裁剪图。</p>
        </div>
        <button
          type="button"
          class="icon-button"
          aria-label="关闭裁剪"
          disabled={cropBusy}
          onclick={() => (cropTarget = null)}
        >×</button>
      </header>

      <div class="crop-stage">
        <div class="crop-canvas">
          <img
            bind:this={cropImageEl}
            src={cropTarget.originalUrl || cropTarget.url}
            alt="待裁剪题目图片"
            onload={handleCropImageLoad}
          />
          <div
            class="crop-box"
            style:left={`${cropRegion.x * 100}%`}
            style:top={`${cropRegion.y * 100}%`}
            style:width={`${cropRegion.width * 100}%`}
            style:height={`${cropRegion.height * 100}%`}
            role="presentation"
            onpointerdown={(event) => startCropDrag(event, "move")}
          >
            {#each ["nw", "ne", "sw", "se"] as handle}
              <button
                type="button"
                class={`crop-handle handle-${handle}`}
                aria-label={`调整裁剪框 ${handle}`}
                onpointerdown={(event) =>
                  startCropDrag(event, handle as "nw" | "ne" | "sw" | "se")}
              ></button>
            {/each}
          </div>
        </div>
      </div>

      {#if error}
        <p class="crop-error" role="alert">{error}</p>
      {/if}

      <footer>
        {#if cropTarget.hasCrop}
          <button
            type="button"
            class="secondary-button compact"
            disabled={cropBusy}
            onclick={restoreCrop}
          >恢复原图</button>
        {/if}
        <span class="footer-spacer"></span>
        <button
          type="button"
          class="secondary-button compact"
          disabled={cropBusy}
          onclick={() => (cropTarget = null)}
        >取消</button>
        <button
          type="button"
          class="primary-button compact"
          disabled={cropBusy}
          onclick={applyCrop}
        >{cropBusy ? "保存中…" : "保存裁剪"}</button>
      </footer>
    </section>
  </div>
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

  .manager-error,
  .crop-error {
    padding: 7px 10px;
    border-radius: var(--radius-sm);
    color: #a34a3b;
    background: var(--error-pale);
  }

  .crop-backdrop {
    position: fixed;
    z-index: 110;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(24, 31, 28, 0.42);
  }

  .crop-dialog {
    display: flex;
    width: min(100%, 780px);
    max-height: 94dvh;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 28px 70px rgba(24, 31, 28, 0.28);
  }

  .crop-dialog header {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px 10px;
  }

  .crop-dialog h2 {
    margin: 0;
    font-size: 1.05rem;
  }

  .crop-dialog header p {
    margin: 3px 0 0;
    color: var(--ink-soft);
    font-size: 0.76rem;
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

  .crop-stage {
    min-height: 0;
    overflow: auto;
    padding: 0 18px 10px;
  }

  .crop-canvas {
    position: relative;
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    line-height: 0;
    user-select: none;
    touch-action: none;
  }

  .crop-canvas img {
    width: 100%;
    height: auto;
    max-height: 60dvh;
    object-fit: contain;
    border-radius: 6px;
  }

  .crop-box {
    position: absolute;
    border: 3px solid #ef7b68;
    border-radius: 6px;
    background: transparent;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.65),
      0 0 0 100vmax rgba(17, 24, 39, 0.22);
    cursor: move;
  }

  .crop-handle {
    position: absolute;
    z-index: 1;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 2px solid #fff;
    border-radius: 50%;
    background: #ef7b68;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18);
    touch-action: none;
  }

  .handle-nw { top: -11px; left: -11px; cursor: nwse-resize; }
  .handle-ne { top: -11px; right: -11px; cursor: nesw-resize; }
  .handle-sw { bottom: -11px; left: -11px; cursor: nesw-resize; }
  .handle-se { right: -11px; bottom: -11px; cursor: nwse-resize; }

  .crop-error {
    margin: 0 18px 8px;
    font-size: 0.76rem;
  }

  .crop-dialog footer {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    padding: 12px 18px 15px;
    border-top: 1px solid var(--line);
  }

  .footer-spacer {
    flex: 1;
  }

  .compact {
    min-height: 38px;
    padding: 0 15px;
    font-size: 0.82rem;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  @media (max-width: 620px) {
    .crop-backdrop {
      place-items: end stretch;
      padding: 0;
    }

    .crop-dialog {
      width: 100%;
      max-height: 92dvh;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    }

    .image-grid {
      grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    }
  }
</style>

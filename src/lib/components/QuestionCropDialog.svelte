<script lang="ts">
  import { onMount } from "svelte";
  import {
    resetAttachmentCrop,
    saveAttachmentCrop,
    type CropMeta,
    type QuestionAttachment,
    type ScanRegion
  } from "../question-bank";

  interface Props {
    attachment: QuestionAttachment;
    confirmLabel?: string;
    allowFullImage?: boolean;
    allowRestore?: boolean;
    oncancel: () => void;
    onsaved: (attachment: QuestionAttachment) => void;
    onusefull?: () => void;
    onrestore?: (attachment: QuestionAttachment) => void;
  }

  let {
    attachment,
    confirmLabel = "保存裁剪",
    allowFullImage = false,
    allowRestore = false,
    oncancel,
    onsaved,
    onusefull,
    onrestore
  }: Props = $props();

  let dialogEl = $state<HTMLElement | null>(null);
  let stageEl = $state<HTMLDivElement | null>(null);
  let cropImageEl = $state<HTMLImageElement | null>(null);
  let displaySize = $state({ width: 0, height: 0 });
  let cropRegion = $state<ScanRegion>({
    x: 0.08,
    y: 0.08,
    width: 0.84,
    height: 0.84
  });
  let busy = $state(false);
  let error = $state("");
  let dragging = $state<{
    type: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    region: ScanRegion;
  } | null>(null);

  function initialRegion(item: QuestionAttachment): ScanRegion {
    const sourceWidth = item.crop?.sourceWidth || item.width;
    const sourceHeight = item.crop?.sourceHeight || item.height;
    if (!item.crop || !sourceWidth || !sourceHeight) {
      return { x: 0.08, y: 0.08, width: 0.84, height: 0.84 };
    }
    return {
      x: item.crop.x / sourceWidth,
      y: item.crop.y / sourceHeight,
      width: item.crop.width / sourceWidth,
      height: item.crop.height / sourceHeight
    };
  }

  function fitImage() {
    if (!stageEl || !cropImageEl) return;
    const naturalWidth = cropImageEl.naturalWidth;
    const naturalHeight = cropImageEl.naturalHeight;
    if (!naturalWidth || !naturalHeight) return;
    const availableWidth = Math.max(1, stageEl.clientWidth - 36);
    const availableHeight = Math.max(1, Math.min(window.innerHeight * 0.58, 620));
    const scale = Math.min(
      availableWidth / naturalWidth,
      availableHeight / naturalHeight
    );
    displaySize = {
      width: Math.max(1, Math.round(naturalWidth * scale)),
      height: Math.max(1, Math.round(naturalHeight * scale))
    };
  }

  function cancel() {
    if (!busy) oncancel();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") cancel();
  }

  function startDrag(
    event: PointerEvent,
    type: "move" | "nw" | "ne" | "sw" | "se"
  ) {
    if (busy) return;
    event.preventDefault();
    event.stopPropagation();
    dragging = {
      type,
      startX: event.clientX,
      startY: event.clientY,
      region: { ...cropRegion }
    };
  }

  function moveCrop(event: PointerEvent) {
    const drag = dragging;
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

  function endDrag() {
    dragging = null;
  }

  function handleImageLoad() {
    fitImage();
  }

  async function applyCrop() {
    if (!cropImageEl || busy) return;
    const sourceWidth = cropImageEl.naturalWidth || attachment.width;
    const sourceHeight = cropImageEl.naturalHeight || attachment.height;
    const x = Math.max(0, Math.round(cropRegion.x * sourceWidth));
    const y = Math.max(0, Math.round(cropRegion.y * sourceHeight));
    const width = Math.max(
      1,
      Math.min(sourceWidth - x, Math.round(cropRegion.width * sourceWidth))
    );
    const height = Math.max(
      1,
      Math.min(sourceHeight - y, Math.round(cropRegion.height * sourceHeight))
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      error = "浏览器无法完成裁剪，请重试";
      return;
    }
    context.drawImage(cropImageEl, x, y, width, height, 0, 0, width, height);

    busy = true;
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
      onsaved(await saveAttachmentCrop(attachment.id, blob, meta));
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "裁剪保存失败，请重试";
    } finally {
      busy = false;
    }
  }

  async function restoreCrop() {
    if (busy) return;
    busy = true;
    error = "";
    try {
      const updated = await resetAttachmentCrop(attachment.id);
      if (onrestore) onrestore(updated);
      else onsaved(updated);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "恢复原图失败，请重试";
    } finally {
      busy = false;
    }
  }

  function useFullImage() {
    if (!busy) onusefull?.();
  }

  onMount(() => {
    cropRegion = initialRegion(attachment);
    dialogEl?.focus();
  });
</script>

<svelte:window
  onkeydown={handleKeydown}
  onpointermove={moveCrop}
  onpointerup={endDrag}
  onresize={fitImage}
/>

<div class="crop-backdrop" role="presentation">
  <div
    bind:this={dialogEl}
    class="crop-dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="question-crop-title"
    tabindex="-1"
  >
    <header>
      <div>
        <h2 id="question-crop-title">裁剪图片</h2>
        <p>拖动裁剪框调整范围，四角可缩放。</p>
      </div>
      <button
        type="button"
        class="icon-button"
        aria-label="关闭裁剪"
        disabled={busy}
        onclick={cancel}
      >×</button>
    </header>

    <div class="crop-stage" bind:this={stageEl}>
      <div
        class="crop-canvas"
        style:width={displaySize.width ? `${displaySize.width}px` : "100%"}
        style:height={displaySize.height ? `${displaySize.height}px` : "240px"}
      >
        <img
          bind:this={cropImageEl}
          src={attachment.originalUrl || attachment.url}
          alt="待裁剪题目图片"
          onload={handleImageLoad}
        />
        <div
          class="crop-box"
          style:left={`${cropRegion.x * 100}%`}
          style:top={`${cropRegion.y * 100}%`}
          style:width={`${cropRegion.width * 100}%`}
          style:height={`${cropRegion.height * 100}%`}
          role="presentation"
          onpointerdown={(event) => startDrag(event, "move")}
        >
          {#each ["nw", "ne", "sw", "se"] as handle}
            <button
              type="button"
              class={`crop-handle handle-${handle}`}
              aria-label={`调整裁剪框 ${handle}`}
              onpointerdown={(event) =>
                startDrag(event, handle as "nw" | "ne" | "sw" | "se")}
            ></button>
          {/each}
        </div>
      </div>
    </div>

    {#if error}
      <p class="crop-error" role="alert">{error}</p>
    {/if}

    <footer>
      {#if allowRestore && attachment.hasCrop}
        <button
          type="button"
          class="secondary-button compact"
          disabled={busy}
          onclick={restoreCrop}
        >恢复原图</button>
      {/if}
      <span class="footer-spacer"></span>
      <button
        type="button"
        class="secondary-button compact"
        disabled={busy}
        onclick={cancel}
      >取消</button>
      {#if allowFullImage}
        <button
          type="button"
          class="secondary-button compact"
          disabled={busy}
          onclick={useFullImage}
        >使用完整图片</button>
      {/if}
      <button
        type="button"
        class="primary-button compact"
        disabled={busy}
        onclick={applyCrop}
      >{busy ? "保存中…" : confirmLabel}</button>
    </footer>
  </div>
</div>

<style>
  .crop-backdrop {
    position: fixed;
    z-index: 220;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(24, 31, 28, 0.48);
  }

  .crop-dialog {
    display: flex;
    width: min(100%, 780px);
    max-height: 94dvh;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: 0 28px 70px rgba(24, 31, 28, 0.32);
  }

  .crop-dialog:focus {
    outline: none;
  }

  header {
    display: flex;
    flex: none;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px 10px;
  }

  h2 {
    margin: 0;
    font-size: 1.05rem;
  }

  header p {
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
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 0;
    overflow: auto;
    padding: 0 18px 10px;
  }

  .crop-canvas {
    position: relative;
    max-width: 100%;
    overflow: hidden;
    flex: none;
    line-height: 0;
    user-select: none;
    touch-action: none;
  }

  .crop-canvas img {
    width: 100%;
    height: 100%;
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
      0 0 0 100vmax rgba(17, 24, 39, 0.25);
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
    padding: 7px 10px;
    border-radius: var(--radius-sm);
    color: #a34a3b;
    background: var(--error-pale);
    font-size: 0.76rem;
  }

  footer {
    display: flex;
    flex: none;
    flex-wrap: wrap;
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

    footer .compact {
      flex: 1 1 auto;
    }
  }
</style>

<script lang="ts">
  import type { OcrQuestion, ScanRegion } from "../question-bank";

  interface Props {
    imageUrl: string;
    imageAlt: string;
    questions: OcrQuestion[];
    selectedIds: string[];
    disabled?: boolean;
    onregion: (id: string, region: ScanRegion) => void;
    ontoggle: (id: string) => void;
  }

  let {
    imageUrl,
    imageAlt,
    questions,
    selectedIds,
    disabled = false,
    onregion,
    ontoggle
  }: Props = $props();

  let stageEl = $state<HTMLDivElement | null>(null);
  let focusedId = $state<string | null>(null);
  let drag = $state<{
    id: string;
    type: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    region: ScanRegion;
  } | null>(null);

  let ordered = $derived(
    [...questions].sort(
      (left, right) =>
        Number(left.region.y) - Number(right.region.y) ||
        Number(left.region.x) - Number(right.region.x)
    )
  );

  let selectedSet = $derived(new Set(selectedIds.map(String)));

  function start(
    event: PointerEvent,
    question: OcrQuestion,
    type: "move" | "nw" | "ne" | "sw" | "se"
  ) {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    focusedId = question.id;
    drag = {
      id: question.id,
      type,
      startX: event.clientX,
      startY: event.clientY,
      region: { ...question.region }
    };
  }

  function move(event: PointerEvent) {
    const current = drag;
    if (!current || !stageEl) return;
    event.preventDefault();
    const bounds = stageEl.getBoundingClientRect();
    const image = stageEl.querySelector("img");
    if (!bounds.width || !bounds.height || !image) return;
    const imageBounds = image.getBoundingClientRect();
    if (!imageBounds.width || !imageBounds.height) return;
    const dx = (event.clientX - current.startX) / imageBounds.width;
    const dy = (event.clientY - current.startY) / imageBounds.height;
    const startRegion = current.region;
    const minWidth = Math.min(0.2, 26 / imageBounds.width);
    const minHeight = Math.min(0.2, 26 / imageBounds.height);
    let left = startRegion.x;
    let top = startRegion.y;
    let right = startRegion.x + startRegion.width;
    let bottom = startRegion.y + startRegion.height;

    if (current.type === "move") {
      left = Math.min(1 - startRegion.width, Math.max(0, startRegion.x + dx));
      top = Math.min(1 - startRegion.height, Math.max(0, startRegion.y + dy));
      right = left + startRegion.width;
      bottom = top + startRegion.height;
    } else {
      if (current.type.includes("w")) {
        left = Math.min(right - minWidth, Math.max(0, startRegion.x + dx));
      }
      if (current.type.includes("e")) {
        right = Math.max(
          left + minWidth,
          Math.min(1, startRegion.x + startRegion.width + dx)
        );
      }
      if (current.type.includes("n")) {
        top = Math.min(bottom - minHeight, Math.max(0, startRegion.y + dy));
      }
      if (current.type.includes("s")) {
        bottom = Math.max(
          top + minHeight,
          Math.min(1, startRegion.y + startRegion.height + dy)
        );
      }
    }

    onregion(current.id, {
      x: left,
      y: top,
      width: Math.max(minWidth, right - left),
      height: Math.max(minHeight, bottom - top)
    });
  }

  function end() {
    drag = null;
  }
</script>

<svelte:window onpointermove={move} onpointerup={end} />

<div class="box-stage" bind:this={stageEl}>
  <div class="box-image-wrap">
    <img src={imageUrl} alt={imageAlt} />
    {#if focusedId === null}
      <div class="dim" aria-hidden="true"></div>
    {/if}
    {#each ordered as question, index (question.id)}
      {@const focused = focusedId === question.id}
      {@const selected = selectedSet.has(question.id)}
      <div
        class="question-box"
        class:focused
        class:selected
        style:left={`${question.region.x * 100}%`}
        style:top={`${question.region.y * 100}%`}
        style:width={`${question.region.width * 100}%`}
        style:height={`${question.region.height * 100}%`}
        role="group"
        aria-label={`第 ${question.questionNo || index + 1} 题${question.text ? `：${question.text.slice(0, 50)}` : ""}`}
        tabindex="0"
        onpointerdown={(event) => start(event, question, "move")}
        onfocus={() => (focusedId = question.id)}
      >
        <label class="box-marker" onpointerdown={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected}
            aria-label={`选择第 ${question.questionNo || index + 1} 题`}
            onchange={() => ontoggle(question.id)}
          />
          <span>{question.questionNo || index + 1}</span>
        </label>
        {#if focused}
          {#each ["nw", "ne", "sw", "se"] as handle}
            <button
              type="button"
              class={`box-handle handle-${handle}`}
              aria-label={`调整第 ${question.questionNo || index + 1} 题题框 ${handle}`}
              onpointerdown={(event) =>
                start(event, question, handle as "nw" | "ne" | "sw" | "se")}
            ></button>
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .box-stage {
    display: flex;
    width: 100%;
    max-height: 72dvh;
    justify-content: center;
    overflow: auto;
    padding: 4px;
    background: #202724;
    border-radius: var(--radius-md);
    touch-action: none;
  }

  .box-image-wrap {
    position: relative;
    display: inline-block;
    align-self: flex-start;
    overflow: hidden;
    max-width: 100%;
    line-height: 0;
    user-select: none;
  }

  .box-image-wrap img {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: calc(72dvh - 8px);
    object-fit: contain;
  }

  .dim {
    position: absolute;
    inset: 0;
    background: rgba(17, 24, 39, 0.22);
    pointer-events: none;
  }

  .question-box {
    position: absolute;
    border: 4px solid rgba(239, 123, 104, 0.72);
    border-radius: 8px;
    cursor: grab;
    outline: none;
  }

  .question-box.selected {
    background: rgba(239, 123, 104, 0.1);
  }

  .question-box.focused {
    z-index: 2;
    border-color: #ef7b68;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.7),
      0 0 0 100vmax rgba(17, 24, 39, 0.22);
    cursor: move;
  }

  .box-marker {
    position: absolute;
    top: 5px;
    left: 5px;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 4px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.7);
    color: #1d2a24;
    font-size: 0.72rem;
    font-weight: 800;
    line-height: 1;
    text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9);
  }

  .box-marker input {
    width: 16px;
    height: 16px;
    accent-color: #ef7b68;
    cursor: pointer;
  }

  .box-handle {
    position: absolute;
    z-index: 3;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 2px solid #fff;
    border-radius: 50%;
    background: #ef7b68;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    touch-action: none;
  }

  .handle-nw { top: -12px; left: -12px; cursor: nwse-resize; }
  .handle-ne { top: -12px; right: -12px; cursor: nesw-resize; }
  .handle-sw { bottom: -12px; left: -12px; cursor: nesw-resize; }
  .handle-se { right: -12px; bottom: -12px; cursor: nwse-resize; }

  @media (max-width: 620px) {
    .box-stage {
      max-height: 58dvh;
      padding: 2px;
    }

    .box-image-wrap img {
      max-height: calc(58dvh - 4px);
    }

    .box-handle {
      width: 22px;
      height: 22px;
    }
  }
</style>

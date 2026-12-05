<script lang="ts">
  import type { ScanRegion } from "../question-bank";

  export interface CandidateBoxItem {
    id: number;
    label: string;
    text?: string;
    region: ScanRegion;
    selected: boolean;
    tone?: "ok" | "warn" | "danger" | "muted";
    disabled?: boolean;
  }

  interface Props {
    imageUrl: string;
    imageAlt: string;
    items: CandidateBoxItem[];
    disabled?: boolean;
    onregion: (id: number, region: ScanRegion) => void;
    oncommit: (id: number, region: ScanRegion) => void;
    ontoggle: (id: number) => void;
    onfocusitem?: (id: number) => void;
  }

  let {
    imageUrl,
    imageAlt,
    items,
    disabled = false,
    onregion,
    oncommit,
    ontoggle,
    onfocusitem
  }: Props = $props();

  let stageEl = $state<HTMLDivElement | null>(null);
  let focusedId = $state<number | null>(null);
  let drag = $state<{
    id: number;
    type: "move" | "nw" | "ne" | "sw" | "se";
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    region: ScanRegion;
    moved: boolean;
  } | null>(null);

  let ordered = $derived(
    [...items].sort(
      (left, right) =>
        Number(left.region.y) - Number(right.region.y) ||
        Number(left.region.x) - Number(right.region.x)
    )
  );

  function start(
    event: PointerEvent,
    item: CandidateBoxItem,
    type: "move" | "nw" | "ne" | "sw" | "se"
  ) {
    if (disabled || item.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    focusedId = item.id;
    onfocusitem?.(item.id);
    drag = {
      id: item.id,
      type,
      startX: event.clientX,
      startY: event.clientY,
      originX: event.clientX,
      originY: event.clientY,
      region: { ...item.region },
      moved: false
    };
  }

  function move(event: PointerEvent) {
    const current = drag;
    if (!current || !stageEl) return;
    event.preventDefault();
    const image = stageEl.querySelector("img");
    if (!image) return;
    const imageBounds = image.getBoundingClientRect();
    if (!imageBounds.width || !imageBounds.height) return;
    if (
      !current.moved &&
      Math.abs(event.clientX - current.originX) + Math.abs(event.clientY - current.originY) > 4
    ) {
      drag = { ...current, moved: true };
    }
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
    const current = drag;
    drag = null;
    if (!current) return;
    if (!current.moved) {
      const item = items.find((entry) => entry.id === current.id);
      if (item && !item.disabled) ontoggle(current.id);
      return;
    }
    const latest = items.find((entry) => entry.id === current.id);
    if (latest) oncommit(current.id, latest.region);
  }
</script>

<svelte:window onpointermove={move} onpointerup={end} />

<div class="box-stage" bind:this={stageEl}>
  <div class="box-image-wrap">
    <img src={imageUrl} alt={imageAlt} />
    {#if focusedId === null}
      <div class="dim" aria-hidden="true"></div>
    {/if}
    {#each ordered as item, index (item.id)}
      {@const focused = focusedId === item.id}
      <div
        class="question-box"
        class:focused
        class:selected={item.selected}
        class:muted={item.tone === "muted"}
        class:danger={item.tone === "danger"}
        class:blocked={item.disabled}
        style:left={`${item.region.x * 100}%`}
        style:top={`${item.region.y * 100}%`}
        style:width={`${item.region.width * 100}%`}
        style:height={`${item.region.height * 100}%`}
        role="button"
        tabindex="0"
        aria-pressed={item.selected}
        aria-label={`${item.label}${item.selected ? "（已选）" : "（未选）"}`}
        title="点击选中/取消，拖动可调整题框范围"
        onpointerdown={(event) => start(event, item, "move")}
        onkeydown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!item.disabled) ontoggle(item.id);
          }
        }}
      >
        <span class="box-marker">
          <span class="box-index">{item.label}</span>
          {#if item.selected}<span class="box-flag">已选</span>{/if}
        </span>
        {#if focused && !item.disabled}
          {#each ["nw", "ne", "sw", "se"] as handle}
            <button
              type="button"
              class={`box-handle handle-${handle}`}
              aria-label={`调整${item.label}题框 ${handle}`}
              onpointerdown={(event) =>
                start(event, item, handle as "nw" | "ne" | "sw" | "se")}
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
    max-height: 60dvh;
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
    max-height: calc(60dvh - 8px);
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
    border: 3px dashed rgba(239, 123, 104, 0.75);
    border-radius: 8px;
    cursor: pointer;
    outline: none;
    background: transparent;
    transition: background 120ms ease, border-color 120ms ease;
  }

  .question-box.selected {
    border-style: solid;
    border-color: #ef7b68;
    background: rgba(239, 123, 104, 0.14);
  }

  .question-box.muted {
    border-color: rgba(148, 163, 184, 0.8);
  }

  .question-box.danger {
    border-color: #d9534f;
  }

  .question-box.blocked {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .question-box.focused {
    z-index: 2;
    border-style: solid;
    border-color: #ef7b68;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.7),
      0 0 0 100vmax rgba(17, 24, 39, 0.18);
    cursor: move;
  }

  .box-marker {
    position: absolute;
    top: 4px;
    left: 4px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.82);
    color: #1d2a24;
    font-size: 0.72rem;
    font-weight: 800;
    line-height: 1.2;
    pointer-events: none;
  }

  .box-flag {
    color: #b23b2c;
  }

  .box-handle {
    position: absolute;
    z-index: 3;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 2px solid #fff;
    border-radius: 50%;
    background: #ef7b68;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    touch-action: none;
  }

  .handle-nw { top: -11px; left: -11px; cursor: nwse-resize; }
  .handle-ne { top: -11px; right: -11px; cursor: nesw-resize; }
  .handle-sw { bottom: -11px; left: -11px; cursor: nesw-resize; }
  .handle-se { right: -11px; bottom: -11px; cursor: nwse-resize; }

  @media (max-width: 620px) {
    .box-stage {
      max-height: 52dvh;
      padding: 2px;
    }

    .box-image-wrap img {
      max-height: calc(52dvh - 4px);
    }
  }
</style>
<script lang="ts">
  import type { ScanRegion } from "../question-bank";

  export interface CandidateBoxItem {
    id: number;
    no?: number;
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
    <!-- 灰色遮罩覆盖全图，已选题框处挖空，凸显选中的题 -->
    <svg class="dim-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <mask id="candidate-box-dim-mask">
          <rect x="0" y="0" width="100" height="100" fill="white" />
          {#each items.filter((item) => item.selected) as item, index (item.id)}
            <rect
              x={item.region.x * 100}
              y={item.region.y * 100}
              width={item.region.width * 100}
              height={item.region.height * 100}
              fill="black"
              rx="0.6"
            />
          {/each}
        </mask>
      </defs>
      <rect
        x="0"
        y="0"
        width="100"
        height="100"
        fill="rgba(17, 24, 39, 0.34)"
        mask="url(#candidate-box-dim-mask)"
      />
    </svg>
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
        <label
          class="box-marker"
          class:beside={item.region.x + item.region.width < 0.9}
          onpointerdown={(event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={item.selected}
            disabled={item.disabled}
            aria-label={`选择${item.label}`}
            onchange={() => {
              if (!item.disabled) ontoggle(item.id);
            }}
          />
          <span class="box-index">{item.no ?? index + 1}</span>
        </label>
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

  .dim-layer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .question-box {
    position: absolute;
    border: 2px solid rgba(226, 86, 63, 0.6);
    border-radius: 6px;
    cursor: pointer;
    outline: none;
    /* 只用描边标记范围，不填充底色，避免盖住题目内容 */
    background: transparent;
    transition: border-color 120ms ease, box-shadow 120ms ease;
  }

  .question-box.selected {
    border: 3px solid #e2563f;
    /* 外发光画在框外，不压住框内文字 */
    box-shadow: 0 0 0 2px rgba(226, 86, 63, 0.25);
  }

  .question-box.muted {
    border-color: rgba(148, 163, 184, 0.9);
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
    border-color: #e2563f;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.85),
      0 0 0 3px rgba(226, 86, 63, 0.35);
    cursor: move;
  }

  .box-marker {
    position: absolute;
    right: 2px;
    bottom: 2px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 6px 1px 3px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.94);
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.18);
    color: #1d2a24;
    font-size: 0.74rem;
    font-weight: 800;
    line-height: 1.3;
    white-space: nowrap;
    cursor: pointer;
  }

  /* 右侧有余量时把勾选框放到题框右外侧，完全不压题干 */
  .box-marker.beside {
    right: auto;
    bottom: 0;
    left: calc(100% + 4px);
  }

  .box-marker input {
    width: 15px;
    height: 15px;
    accent-color: #e2563f;
    cursor: pointer;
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
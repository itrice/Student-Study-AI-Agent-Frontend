<script lang="ts">
  type SubjectKind = "chinese" | "math" | "english";
  type SubjectStatus = "done" | "pending" | "empty";

  interface Metric {
    label: string;
    value: number | string;
  }

  interface Props {
    kind: SubjectKind;
    label: string;
    name: string;
    href: string;
    status: SubjectStatus;
    progress: number;
    metrics: Metric[];
    encouragement?: string;
  }

  let {
    kind,
    label,
    name,
    href,
    status,
    progress,
    metrics,
    encouragement = ""
  }: Props = $props();

  let statusLabel = $derived(
    status === "done"
      ? "已完成"
      : status === "pending"
        ? "待完成"
        : "今天暂无任务"
  );
</script>

<article class={`home-subject-card home-subject-card-${kind}`}>
  <span class="card-sparkles" aria-hidden="true">
    <span class="sparkle s1"></span>
    <span class="sparkle s2"></span>
    <span class="sparkle s3"></span>
  </span>

  <div class="card-heading">
    <span class={`subject-tag subject-tag-${kind}`}>{label}</span>
    <span class:done={status === "done"} class="subject-status">
      <span class="status-icon" aria-hidden="true">
        {#if status === "done"}
          <svg viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="7" />
            <path d="m6.7 10.1 2 2 4.5-4.6" />
          </svg>
        {:else if status === "pending"}
          <svg viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="7" />
            <path d="M10 6.2v4.3l2.7 1.6" />
          </svg>
        {:else}
          <svg viewBox="0 0 20 20">
            <path d="M5 3.5h7l3 3v10H5z" />
            <path d="M12 3.5v3h3M7.5 10h5M7.5 13h3" />
          </svg>
        {/if}
      </span>
      {statusLabel}
    </span>
    <span class="subject-icon" aria-hidden="true">
      {#if kind === "chinese"}
        <svg viewBox="0 0 24 24">
          <path d="M4 5.5c2.5-1.5 5.3-1.5 8 0v13c-2.7-1.5-5.5-1.5-8 0v-13Z" />
          <path d="M12 5.5c2.7-1.5 5.5-1.5 8 0v13c-2.5-1.5-5.3-1.5-8 0v-13Z" />
          <path d="M7 9c1-.4 2-.3 3 .1M7 12c1-.4 2-.3 3 .1M14 9.1c1-.4 2-.5 3-.1M14 12.1c1-.4 2-.5 3-.1" />
        </svg>
      {:else if kind === "math"}
        <svg viewBox="0 0 24 24">
          <path d="M4.5 17.5 9 8l4.5 9.5h-9Z" />
          <circle cx="17.5" cy="8" r="3" />
          <path d="M4 20h16M5 17.5h2M8 12h2M10.5 17.5h2" />
        </svg>
      {:else}
        <svg viewBox="0 0 24 24">
          <path d="M4 5.5h16v10H10l-4 3v-3H4v-10Z" />
          <path d="m7.5 12 1.6-4 1.6 4M8 10.7h2.2M13 8v4M13 8h1.2a1.1 1.1 0 0 1 0 2.2H13M13 10.2h1.4a1.1 1.1 0 0 1 0 2.2H13" />
        </svg>
      {/if}
    </span>
  </div>

  <h2>{name}</h2>

  <div class="metric-grid">
    {#each metrics as metric}
      <div>
        <strong>{metric.value}</strong>
        <span>{metric.label}</span>
      </div>
    {/each}
  </div>

  <div class="card-progress">
    <div class="progress-label">
      <span>掌握进度</span>
      <strong>{progress}%</strong>
    </div>
    <div
      class="progress-track"
      role="meter"
      aria-label={`${name}掌握进度`}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={progress}
    >
      <i style={`width: ${progress}%`}></i>
    </div>
  </div>

  <div class="card-footer">
    {#if encouragement}
      <span class="encouragement">{encouragement}</span>
    {:else}
      <span class="encouragement-placeholder"></span>
    {/if}
    <a class="subject-action" {href} aria-label={`进入${name}`}>
      {status === "empty"
        ? "查看安排"
        : status === "done"
          ? "继续学习"
          : "继续"}
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="m7.5 4.5 5 5.5-5 5.5" />
      </svg>
    </a>
  </div>
</article>

<style>
  .home-subject-card {
    --subject-accent: var(--english);
    --subject-pale: var(--english-pale);
    --subject-ink: var(--english-ink);
    position: relative;
    display: flex;
    height: 100%;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    gap: 10px;
    overflow: hidden;
    padding: clamp(15px, 1.7vw, 22px);
    border: 1px solid rgba(255, 255, 255, 0.9);
    border-radius: var(--radius-lg);
    background:
      radial-gradient(
        120% 78% at 100% 0%,
        color-mix(in srgb, var(--subject-accent) 26%, #fff) 0%,
        rgba(255, 255, 255, 0) 66%
      ),
      var(--card);
    box-shadow:
      0 12px 30px color-mix(in srgb, var(--subject-accent) 16%, rgba(31, 41, 36, 0.06)),
      0 2px 6px rgba(31, 41, 36, 0.04);
  }

  .home-subject-card-chinese {
    --subject-accent: var(--chinese);
    --subject-pale: var(--chinese-pale);
    --subject-ink: var(--chinese-ink);
  }

  .home-subject-card-math {
    --subject-accent: var(--math);
    --subject-pale: var(--math-pale);
    --subject-ink: var(--math-ink);
  }

  .home-subject-card-english {
    --subject-accent: var(--english);
    --subject-pale: var(--english-pale);
    --subject-ink: var(--english-ink);
  }

  .card-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .card-sparkles {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .sparkle {
    position: absolute;
    background: var(--subject-ink);
    clip-path: polygon(
      50% 0%,
      61% 35%,
      98% 35%,
      68% 57%,
      79% 91%,
      50% 70%,
      21% 91%,
      32% 57%,
      2% 35%,
      39% 35%
    );
  }

  .s1 {
    top: 6px;
    right: 58px;
    width: 9px;
    height: 9px;
    opacity: 0.32;
  }

  .s2 {
    top: 20px;
    right: 82px;
    width: 6px;
    height: 6px;
    opacity: 0.22;
  }

  .s3 {
    top: 10px;
    right: 104px;
    width: 5px;
    height: 5px;
    opacity: 0.16;
  }

  .home-subject-card > :not(.card-sparkles) {
    position: relative;
    z-index: 1;
  }

  .subject-tag {
    display: inline-flex;
    min-height: 28px;
    align-items: center;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    color: var(--subject-ink);
    background: var(--subject-pale);
    font-size: 0.76rem;
    font-weight: 800;
  }

  .subject-tag-chinese,
  .subject-tag-math,
  .subject-tag-english {
    background: var(--subject-pale);
  }

  .subject-status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 28px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.7rem;
    white-space: nowrap;
  }

  .subject-status.done {
    color: var(--success-ink);
    background: var(--success-pale);
    font-weight: 700;
  }

  .status-icon {
    display: grid;
    width: 17px;
    height: 17px;
    place-items: center;
  }

  .status-icon svg {
    width: 17px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .subject-icon {
    position: relative;
    display: grid;
    width: 42px;
    height: 42px;
    place-items: center;
    margin-left: auto;
    border-radius: var(--radius-pill);
    box-shadow:
      inset 0 0 0 2px rgba(255, 255, 255, 0.85),
      0 4px 10px rgba(31, 41, 36, 0.06);
  }

  /* 学科图标角上的小星星贴纸 */
  .subject-icon::after {
    position: absolute;
    top: -5px;
    right: -5px;
    width: 15px;
    height: 15px;
    background: var(--subject-ink);
    clip-path: polygon(
      50% 0%,
      61% 35%,
      98% 35%,
      68% 57%,
      79% 91%,
      50% 70%,
      21% 91%,
      32% 57%,
      2% 35%,
      39% 35%
    );
    content: "";
  }

  .home-subject-card-chinese .subject-icon,
  .home-subject-card-math .subject-icon,
  .home-subject-card-english .subject-icon {
    color: var(--subject-ink);
    background: var(--subject-pale);
  }

  .subject-icon svg {
    width: 21px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  h2 {
    margin: 0;
    color: var(--ink);
    font-size: clamp(1.25rem, 1.7vw, 1.55rem);
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  .metric-grid {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: 8px;
    min-height: 0;
  }

  .metric-grid div {
    display: grid;
    min-height: clamp(76px, 10vh, 108px);
    min-width: 0;
    align-content: center;
    gap: 6px;
    padding: 12px;
    border-radius: var(--radius-md);
    background: var(--subject-pale);
  }

  .metric-grid strong {
    color: var(--subject-ink);
    font-family: var(--latin);
    font-size: clamp(1.6rem, 2.2vw, 2.1rem);
    font-weight: 750;
    letter-spacing: -0.03em;
    line-height: 1;
  }

  .metric-grid span {
    color: var(--ink-soft);
    font-size: 0.74rem;
    font-weight: 600;
    line-height: 1.3;
    white-space: normal;
  }

  .card-progress {
    display: grid;
    gap: 6px;
  }

  .progress-label {
    display: flex;
    justify-content: space-between;
    color: var(--ink-soft);
    font-size: 0.74rem;
  }

  .progress-label strong {
    color: var(--ink);
    font-family: var(--latin);
    font-size: 0.84rem;
  }

  .progress-track {
    height: 8px;
    overflow: hidden;
    margin-top: 0;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--subject-accent) 20%, #fff);
  }

  .progress-track i {
    display: block;
    height: 100%;
    border-radius: inherit;
  }

  .home-subject-card-chinese .progress-track i,
  .home-subject-card-math .progress-track i,
  .home-subject-card-english .progress-track i {
    background: var(--subject-accent);
  }

  .card-footer {
    display: flex;
    min-height: 34px;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .encouragement {
    color: var(--success-ink);
    font-size: 0.72rem;
    font-weight: 650;
    line-height: 1.35;
    white-space: normal;
  }

  .encouragement-placeholder {
    display: block;
  }

  .subject-action {
    display: inline-flex;
    min-height: 38px;
    flex: none;
    align-items: center;
    gap: 4px;
    padding: 0 18px;
    border: none;
    border-radius: var(--radius-pill);
    color: var(--subject-ink);
    background: var(--subject-accent);
    box-shadow: 0 5px 14px color-mix(in srgb, var(--subject-accent) 55%, transparent);
    font-size: 0.8rem;
    font-weight: 750;
    transition:
      filter 160ms ease,
      transform 160ms ease;
  }

  .subject-action:hover {
    filter: brightness(0.95);
    transform: translateY(-1px);
  }

  .subject-action svg {
    width: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (max-width: 1100px) {
    .card-sparkles {
      display: none;
    }

    .home-subject-card {
      gap: 5px;
      padding: 10px 13px;
    }

    .metric-grid div {
      min-height: 50px;
      padding: 6px 8px;
    }

    .metric-grid strong {
      font-size: 1.45rem;
    }

    .metric-grid span {
      font-size: 0.68rem;
    }

    h2 {
      font-size: 1.12rem;
    }

    .card-progress {
      gap: 3px;
    }

    .progress-label {
      font-size: 0.66rem;
    }

    .card-footer {
      min-height: 28px;
    }

    .subject-action {
      min-height: 28px;
      padding: 0 10px;
      font-size: 0.7rem;
    }
  }

  @media (max-width: 620px) {
    .home-subject-card {
      gap: 4px;
      padding: 8px 10px;
    }

    .subject-tag {
      min-height: 22px;
      padding: 0 7px;
      font-size: 0.66rem;
    }

    .subject-status {
      min-height: 22px;
      padding: 0 6px;
      font-size: 0.62rem;
    }

    .subject-icon {
      width: 30px;
      height: 30px;
    }

    .subject-icon svg {
      width: 18px;
    }

    h2 {
      font-size: 0.98rem;
    }

    .metric-grid {
      gap: 5px;
    }

    .metric-grid div {
      min-height: 43px;
      padding: 4px 5px;
    }

    .metric-grid strong {
      font-size: 1.15rem;
    }

    .metric-grid span {
      font-size: 0.58rem;
    }

    .progress-track {
      height: 4px;
    }

    .subject-action {
      min-height: 27px;
      font-size: 0.66rem;
    }

    .encouragement {
      font-size: 0.58rem;
    }
  }

  @media (max-height: 720px) and (max-width: 1100px) {
    .home-subject-card {
      gap: 2px;
      padding: 6px 9px;
    }

    .subject-tag {
      min-height: 18px;
      font-size: 0.61rem;
    }

    .subject-status {
      font-size: 0.58rem;
    }

    .subject-icon {
      width: 22px;
      height: 22px;
    }

    h2 {
      font-size: 0.84rem;
    }

    .metric-grid div {
      min-height: 38px;
      padding: 3px 4px;
    }

    .metric-grid strong {
      font-size: 0.9rem;
    }

    .metric-grid span {
      font-size: 0.54rem;
    }

    .progress-label {
      font-size: 0.54rem;
    }

    .progress-track {
      height: 3px;
    }

    .card-footer {
      min-height: 24px;
    }

    .subject-action {
      min-height: 23px;
      font-size: 0.62rem;
    }

    .encouragement {
      font-size: 0.54rem;
    }
  }
</style>

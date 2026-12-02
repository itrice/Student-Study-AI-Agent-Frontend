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
    <a {href} aria-label={`进入${name}`}>
      {status === "empty" ? "查看安排" : "继续"}
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="m7.5 4.5 5 5.5-5 5.5" />
      </svg>
    </a>
  </div>
</article>

<style>
  .home-subject-card {
    display: flex;
    height: 100%;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
    padding: clamp(13px, 2vw, 20px);
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--card);
    box-shadow: 0 8px 24px rgba(61, 57, 45, 0.035);
  }

  .card-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .subject-tag {
    display: inline-flex;
    min-height: 25px;
    align-items: center;
    padding: 0 9px;
    border-radius: 8px;
    color: #fff;
    font-size: 0.74rem;
    font-weight: 750;
  }

  .subject-tag-chinese {
    background: var(--chinese);
  }

  .subject-tag-math {
    background: var(--math);
  }

  .subject-tag-english {
    background: var(--english);
  }

  .subject-status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ink-soft);
    font-size: 0.73rem;
    white-space: nowrap;
  }

  .subject-status.done {
    color: var(--success);
    font-weight: 700;
  }

  .status-icon {
    display: grid;
    width: 18px;
    height: 18px;
    place-items: center;
  }

  .status-icon svg {
    width: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .subject-icon {
    display: grid;
    width: 30px;
    height: 30px;
    place-items: center;
    margin-left: auto;
    border-radius: 8px;
  }

  .home-subject-card-chinese .subject-icon {
    color: var(--chinese);
    background: var(--chinese-pale);
  }

  .home-subject-card-math .subject-icon {
    color: var(--math);
    background: var(--math-pale);
  }

  .home-subject-card-english .subject-icon {
    color: var(--english);
    background: var(--english-pale);
  }

  .subject-icon svg {
    width: 19px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  h2 {
    margin: 0;
    font-size: 1.18rem;
    line-height: 1.25;
  }

  .metric-grid {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: 6px;
    min-height: 0;
  }

  .metric-grid div {
    display: grid;
    min-width: 0;
    gap: 1px;
    padding: 8px;
    border-radius: 8px;
    background: rgba(247, 240, 225, 0.48);
  }

  .metric-grid strong {
    font-family: var(--latin);
    font-size: 1.35rem;
    line-height: 1.1;
  }

  .metric-grid span {
    color: var(--ink-soft);
    font-size: 0.68rem;
    line-height: 1.2;
    white-space: normal;
  }

  .card-progress {
    display: grid;
    gap: 4px;
  }

  .progress-label {
    display: flex;
    justify-content: space-between;
    color: var(--ink-soft);
    font-size: 0.7rem;
  }

  .progress-label strong {
    color: var(--ink);
    font-family: var(--latin);
  }

  .progress-track {
    height: 6px;
    overflow: hidden;
    border-radius: 999px;
    background: #ece6da;
  }

  .progress-track i {
    display: block;
    height: 100%;
    border-radius: inherit;
  }

  .home-subject-card-chinese .progress-track i {
    background: var(--chinese);
  }

  .home-subject-card-math .progress-track i {
    background: var(--math);
  }

  .home-subject-card-english .progress-track i {
    background: var(--english);
  }

  .card-footer {
    display: flex;
    min-height: 25px;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .encouragement {
    color: var(--success);
    font-size: 0.7rem;
    line-height: 1.25;
    white-space: normal;
  }

  .encouragement-placeholder {
    display: block;
  }

  .card-footer a {
    display: inline-flex;
    min-height: 30px;
    flex: none;
    align-items: center;
    gap: 2px;
    color: var(--ink);
    font-size: 0.78rem;
    font-weight: 700;
  }

  .card-footer svg {
    width: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (max-width: 1100px) {
    .home-subject-card {
      display: grid;
      grid-template-columns: minmax(130px, 0.7fr) minmax(0, 1.3fr);
      grid-template-rows: auto auto minmax(0, 1fr);
      align-content: center;
      gap: 4px 16px;
    }

    .card-heading {
      grid-column: 1;
    }

    h2 {
      grid-column: 1;
    }

    .metric-grid {
      grid-column: 2;
      grid-row: 1 / span 2;
      gap: 5px;
    }

    .card-progress {
      grid-column: 1;
    }

    .card-footer {
      grid-column: 2;
      grid-row: 3;
    }
  }

  @media (max-width: 620px) {
    .home-subject-card {
      grid-template-columns: minmax(105px, 0.65fr) minmax(0, 1.35fr);
      gap: 3px 9px;
      padding: 9px 11px;
    }

    .subject-tag {
      min-height: 22px;
      padding: 0 7px;
      font-size: 0.68rem;
    }

    .subject-status {
      font-size: 0.66rem;
    }

    .subject-icon {
      display: none;
    }

    .subject-icon svg {
      width: 16px;
    }

    h2 {
      font-size: 0.98rem;
    }

    .metric-grid div {
      padding: 5px 6px;
    }

    .metric-grid strong {
      font-size: 1.08rem;
    }

    .metric-grid span {
      font-size: 0.61rem;
    }

    .card-progress {
      margin-top: 2px;
    }

    .progress-label {
      font-size: 0.62rem;
    }

    .card-footer {
      min-height: 18px;
    }

    .card-footer a {
      min-height: 26px;
      font-size: 0.7rem;
    }

    .encouragement {
      font-size: 0.62rem;
    }
  }

  @media (max-height: 720px) and (max-width: 1100px) {
    .home-subject-card {
      gap: 1px 8px;
      padding: 4px 9px;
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
      padding: 2px 4px;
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
      min-height: 14px;
    }

    .card-footer a {
      min-height: 18px;
      font-size: 0.62rem;
    }

    .encouragement {
      font-size: 0.54rem;
    }
  }
</style>

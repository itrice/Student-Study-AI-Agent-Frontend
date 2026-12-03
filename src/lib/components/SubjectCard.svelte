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
    --subject-tag-bg: #e5f1ec;
    --subject-tag-ink: #4f7a68;
    display: flex;
    height: 100%;
    min-width: 0;
    min-height: 0;
    flex-direction: column;
    gap: 9px;
    overflow: hidden;
    padding: clamp(15px, 1.7vw, 23px);
    border: 1px solid rgba(215, 201, 176, 0.72);
    border-radius: 14px;
    background:
      linear-gradient(180deg, rgba(255, 253, 247, 0.98), rgba(252, 248, 239, 0.9)),
      var(--card);
    box-shadow:
      0 12px 32px rgba(61, 57, 45, 0.055),
      inset 0 1px 0 rgba(255, 255, 255, 0.85);
  }

  .home-subject-card-chinese {
    --subject-accent: var(--chinese);
    --subject-pale: #f5ebe2;
    --subject-tag-bg: #f5e9de;
    --subject-tag-ink: #8a6248;
  }

  .home-subject-card-math {
    --subject-accent: var(--math);
    --subject-pale: var(--math-pale);
    --subject-tag-bg: #e8f0f8;
    --subject-tag-ink: #547394;
  }

  .home-subject-card-english {
    --subject-accent: var(--english);
    --subject-pale: var(--english-pale);
    --subject-tag-bg: #e5f1ec;
    --subject-tag-ink: #4f7a68;
  }

  .card-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .subject-tag {
    display: inline-flex;
    min-height: 27px;
    align-items: center;
    padding: 0 10px;
    border: 1px solid rgba(215, 201, 176, 0.44);
    border-radius: 8px;
    color: var(--subject-tag-ink);
    background: var(--subject-tag-bg);
    font-size: 0.76rem;
    font-weight: 800;
  }

  .subject-tag-chinese {
    background: #f5e9de;
  }

  .subject-tag-math {
    background: #e8f0f8;
  }

  .subject-tag-english {
    background: #e5f1ec;
  }

  .subject-status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 27px;
    padding: 0 8px;
    border-radius: 999px;
    color: var(--ink-soft);
    background: rgba(247, 240, 225, 0.62);
    font-size: 0.72rem;
    white-space: nowrap;
  }

  .subject-status.done {
    color: var(--success);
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
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    margin-left: auto;
    border: 1px solid rgba(215, 201, 176, 0.46);
    border-radius: 10px;
  }

  .home-subject-card-chinese .subject-icon {
    color: var(--subject-accent);
    background: var(--subject-pale);
  }

  .home-subject-card-math .subject-icon {
    color: var(--subject-accent);
    background: var(--subject-pale);
  }

  .home-subject-card-english .subject-icon {
    color: var(--subject-accent);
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
    font-size: clamp(1.35rem, 1.8vw, 1.7rem);
    font-weight: 650;
    letter-spacing: -0.025em;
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
    min-height: 74px;
    min-width: 0;
    align-content: center;
    gap: 4px;
    padding: 10px;
    border: 1px solid rgba(215, 201, 176, 0.38);
    border-radius: 10px;
    background:
      linear-gradient(180deg, rgba(255, 253, 247, 0.84), var(--subject-pale));
  }

  .metric-grid strong {
    color: var(--ink);
    font-family: var(--latin);
    font-size: clamp(1.75rem, 2.4vw, 2.3rem);
    font-weight: 750;
    letter-spacing: -0.035em;
    line-height: 1;
  }

  .metric-grid span {
    color: var(--ink-soft);
    font-size: 0.76rem;
    font-weight: 650;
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
    font-size: 0.76rem;
  }

  .progress-label strong {
    color: var(--ink);
    font-family: var(--latin);
    font-size: 0.86rem;
  }

  .progress-track {
    height: 7px;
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
    background: var(--subject-accent);
  }

  .home-subject-card-math .progress-track i {
    background: var(--subject-accent);
  }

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
    color: var(--success);
    font-size: 0.74rem;
    font-weight: 650;
    line-height: 1.35;
    white-space: normal;
  }

  .encouragement-placeholder {
    display: block;
  }

  .subject-action {
    display: inline-flex;
    min-height: 36px;
    flex: none;
    align-items: center;
    gap: 3px;
    padding: 0 13px;
    border: 1px solid #cadfd1;
    border-radius: 999px;
    color: #4f7a62;
    background: var(--success-pale);
    font-size: 0.8rem;
    font-weight: 700;
  }

  .subject-action:hover {
    border-color: #b9d4c0;
    background: #e4f2e7;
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

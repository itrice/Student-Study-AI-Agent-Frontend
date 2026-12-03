<script lang="ts">
  type SubjectKind = "chinese" | "math" | "english";

  interface Props {
    kind: SubjectKind;
    label: string;
    title: string;
    summary: string;
    status: string;
    href?: string;
  }

  let { kind, label, title, summary, status, href }: Props = $props();
</script>

<article class={`parent-subject-card parent-subject-card-${kind}`}>
  <div class="card-top">
    <span class="subject-tag">{label}</span>
    <span class="subject-status" class:ready={Boolean(href)}>{status}</span>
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

  <h2>{title}</h2>
  <p class="summary">{summary}</p>

  <div class="card-footer">
    {#if href}
      <a class="enter-link" {href}>
        进入设置
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7.5 4.5 5 5.5-5 5.5" />
        </svg>
      </a>
    {:else}
      <span class="enter-link disabled">进入设置</span>
    {/if}
  </div>
</article>

<style>
  .parent-subject-card {
    --subject-accent: var(--english);
    --subject-pale: var(--english-pale);
    --subject-ink: var(--english-ink);
    display: flex;
    height: 100%;
    min-height: 252px;
    min-width: 0;
    flex-direction: column;
    gap: 10px;
    padding: clamp(16px, 1.7vw, 22px);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background:
      radial-gradient(
        120% 76% at 100% 0%,
        color-mix(in srgb, var(--subject-accent) 18%, #fff) 0%,
        rgba(255, 255, 255, 0) 64%
      ),
      var(--card);
    box-shadow: var(--shadow-sm);
  }

  .parent-subject-card-chinese {
    --subject-accent: var(--chinese);
    --subject-pale: var(--chinese-pale);
    --subject-ink: var(--chinese-ink);
  }

  .parent-subject-card-math {
    --subject-accent: var(--math);
    --subject-pale: var(--math-pale);
    --subject-ink: var(--math-ink);
  }

  .card-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .subject-tag {
    display: inline-flex;
    min-height: 26px;
    align-items: center;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    color: var(--subject-ink);
    background: var(--subject-pale);
    font-size: 0.72rem;
    font-weight: 800;
  }

  .subject-status {
    display: inline-flex;
    min-height: 26px;
    align-items: center;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.68rem;
  }

  .subject-status.ready {
    color: var(--subject-ink);
    background: var(--subject-pale);
    font-weight: 700;
  }

  .subject-icon {
    display: grid;
    width: 38px;
    height: 38px;
    place-items: center;
    margin-left: auto;
    border-radius: var(--radius-pill);
    color: var(--subject-ink);
    background: var(--subject-pale);
    box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.85);
  }

  .subject-icon svg {
    width: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  h2 {
    margin: 0;
    color: var(--ink);
    font-size: clamp(1.1rem, 1.5vw, 1.3rem);
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .summary {
    display: -webkit-box;
    overflow: hidden;
    margin: 0;
    color: var(--ink-soft);
    font-size: 0.8rem;
    line-height: 1.6;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .card-footer {
    display: flex;
    justify-content: flex-end;
    margin-top: auto;
    padding-top: 6px;
  }

  .enter-link {
    display: inline-flex;
    min-height: 34px;
    align-items: center;
    gap: 3px;
    padding: 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--subject-ink);
    background: var(--subject-pale);
    font-size: 0.76rem;
    font-weight: 700;
    text-decoration: none;
  }

  .enter-link svg {
    width: 13px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .enter-link.disabled {
    color: var(--ink-soft);
    background: var(--paper-deep);
    cursor: default;
  }

  @media (max-width: 620px) {
    .parent-subject-card {
      gap: 8px;
      min-height: 216px;
      padding: 14px 16px;
    }

    h2 {
      font-size: 1.02rem;
    }
  }
</style>

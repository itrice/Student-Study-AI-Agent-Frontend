<script lang="ts">
  import { onMount } from "svelte";
  import { api } from "../../lib/api";

  interface HomeSummary {
    date: string;
    tasks: {
      math: {
        due: number;
        total?: number;
        mastered?: number;
      };
    };
  }

  interface DailyFeedback {
    totals: {
      attempts: number;
    };
  }

  let loading = $state(true);
  let loadError = $state("");
  let home = $state<HomeSummary | null>(null);
  let daily = $state<DailyFeedback | null>(null);

  async function load() {
    loading = true;
    loadError = "";
    try {
      const nextHome = await api<HomeSummary>("/home/summary");
      const nextDaily = await api<DailyFeedback>(
        `/feedback/daily?date=${encodeURIComponent(nextHome.date)}`
      ).catch(() => null);
      home = nextHome;
      daily = nextDaily;
    } catch (error) {
      loadError = error instanceof Error ? error.message : "数学数据加载失败。";
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void load();
  });
</script>

<svelte:head>
  <title>数学 · 学习中心</title>
</svelte:head>

<section class="math-page" aria-labelledby="math-title">
  <header class="training-heading">
    <h1 id="math-title">
      <span class="subject-name">数学</span>
      <span class="title-separator" aria-hidden="true">·</span>
      <span>错题复习</span>
    </h1>
  </header>

  {#if loading}
    <div class="state-card" role="status">正在加载数学任务…</div>
  {:else if loadError}
    <div class="state-card">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={load}>
        重新加载
      </button>
    </div>
  {:else if home}
    <section class="math-overview" aria-label="数学复习概览">
      <div class="metric">
        <strong>{home.tasks.math.due}</strong>
        <span>待复习</span>
      </div>
      <div class="metric">
        <strong>{daily?.totals.attempts || 0}</strong>
        <span>今日已练</span>
      </div>
      <div class="metric">
        <strong>{home.tasks.math.mastered || 0}</strong>
        <span>已掌握</span>
      </div>
    </section>

    <section class="action-card">
      {#if home.tasks.math.due > 0}
        <a class="primary-button" href="/math/review">
          {daily?.totals.attempts ? "继续今日复习" : "开始今日复习"}
        </a>
      {:else}
        <div class="empty-copy">今天没有到期错题</div>
      {/if}
      <a class="secondary-button" href="/math/library">题库</a>
    </section>
  {/if}
</section>

<style>
  .math-page {
    display: flex;
    width: min(100%, 940px);
    height: calc(100dvh - 154px);
    min-height: 470px;
    flex-direction: column;
    gap: 18px;
    overflow: hidden;
    margin: 0 auto;
  }

  .training-heading h1 {
    display: inline-flex;
    align-items: baseline;
    gap: 9px;
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.9rem, 3.6vw, 2.9rem);
    font-weight: 600;
    letter-spacing: -0.035em;
    line-height: 1.15;
    white-space: nowrap;
  }

  .subject-name,
  .title-separator {
    color: var(--math-ink);
  }

  .subject-name {
    font-weight: 650;
  }

  .math-overview {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .metric {
    display: grid;
    min-height: 108px;
    place-items: center;
    align-content: center;
    gap: 4px;
    padding: 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--math-pale);
  }

  .metric strong {
    color: var(--math-ink);
    font-family: var(--latin);
    font-size: 2rem;
  }

  .metric span,
  .empty-copy {
    color: var(--ink-soft);
    font-size: 0.88rem;
  }

  .action-card,
  .state-card {
    display: flex;
    min-height: 160px;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--card);
    box-shadow: var(--shadow-md);
  }

  .state-card {
    flex-direction: column;
  }

  .state-card p {
    margin: 0;
    color: var(--ink-soft);
  }

  @media (max-width: 620px) {
    .math-page {
      height: calc(100dvh - 174px);
      min-height: 0;
      gap: 12px;
    }

    .training-heading h1 {
      gap: 5px;
      font-size: 1.65rem;
    }

    .metric {
      min-height: 88px;
      padding: 8px;
    }

    .metric strong {
      font-size: 1.55rem;
    }

    .action-card {
      flex-direction: column;
    }

    .action-card :global(.primary-button),
    .action-card :global(.secondary-button) {
      width: 100%;
    }
  }
</style>

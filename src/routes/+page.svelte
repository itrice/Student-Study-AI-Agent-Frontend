<script lang="ts">
  import { onMount } from "svelte";
  import SubjectCard from "../lib/components/SubjectCard.svelte";
  import { api } from "../lib/api";

  interface HomeTask {
    due: number;
    deferred?: number;
    reviewedToday?: number;
    total?: number;
    mastered?: number;
  }

  interface HomeSummary {
    date: string;
    quote: string;
    totalDays: number;
    week: Array<{
      date: string;
      active: boolean;
      math: boolean;
      vocab: boolean;
    }>;
    tasks: {
      chinese: HomeTask;
      english: HomeTask;
      math: HomeTask;
    };
  }

  interface VocabSettings {
    textbooks: {
      chinese: number | null;
      english: number | null;
    };
  }

  interface TrainingPlan {
    subject: "chinese" | "english";
    textbookName: string;
    totalWords: number;
    todayNewCount: number;
    dueReviewCount: number;
    activeReviewCount: number;
    masteredReviewCount: number;
  }

  interface DailyFeedback {
    totals: {
      attempts: number;
      correctAttempts: number;
    };
  }

  type SubjectStatus = "done" | "pending" | "empty";

  interface SubjectView {
    kind: "chinese" | "math" | "english";
    label: string;
    name: string;
    href: string;
    status: SubjectStatus;
    progress: number;
    metrics: Array<{ label: string; value: number | string }>;
  }

  let loading = $state(true);
  let loadError = $state("");
  let home = $state<HomeSummary | null>(null);
  let chinesePlan = $state<TrainingPlan | null>(null);
  let englishPlan = $state<TrainingPlan | null>(null);
  let daily = $state<DailyFeedback | null>(null);
  let requestId = 0;

  function percent(mastered: number, total: number) {
    return total > 0 ? Math.round((mastered / total) * 100) : 0;
  }

  function activeStreak(summary: HomeSummary | null) {
    if (!summary?.week?.length) return "0";
    let days = 0;
    for (let index = summary.week.length - 1; index >= 0; index -= 1) {
      if (!summary.week[index].active) break;
      days += 1;
    }
    return days === 7 && summary.totalDays > 7 ? "7+" : String(days);
  }

  async function loadPlan(
    subject: "chinese" | "english",
    textbookId: number | null
  ) {
    if (!textbookId) return null;
    try {
      return await api<TrainingPlan>(
        `/vocab/training-plan?subject=${subject}&textbookId=${textbookId}`
      );
    } catch {
      return null;
    }
  }

  async function loadHome() {
    const currentRequest = ++requestId;
    loading = true;
    loadError = "";
    try {
      const nextHome = await api<HomeSummary>("/home/summary");
      const [settings, nextDaily] = await Promise.all([
        api<VocabSettings>("/vocab/settings"),
        api<DailyFeedback>(
          `/feedback/daily?date=${encodeURIComponent(nextHome.date)}`
        ).catch(() => null)
      ]);
      const [nextChinesePlan, nextEnglishPlan] = await Promise.all([
        loadPlan("chinese", settings.textbooks.chinese),
        loadPlan("english", settings.textbooks.english)
      ]);
      if (currentRequest !== requestId) return;
      home = nextHome;
      daily = nextDaily;
      chinesePlan = nextChinesePlan;
      englishPlan = nextEnglishPlan;
    } catch (error) {
      if (currentRequest === requestId) {
        loadError =
          error instanceof Error ? error.message : "首页数据加载失败";
      }
    } finally {
      if (currentRequest === requestId) loading = false;
    }
  }

  let subjectViews = $derived.by<SubjectView[]>(() => {
    if (!home) return [];
    const chineseTask =
      Boolean(chinesePlan) &&
      ((chinesePlan?.todayNewCount || 0) > 0 ||
        (chinesePlan?.dueReviewCount || 0) > 0 ||
        (home.tasks.chinese.reviewedToday || 0) > 0);
    const englishTask =
      Boolean(englishPlan) &&
      ((englishPlan?.todayNewCount || 0) > 0 ||
        (englishPlan?.dueReviewCount || 0) > 0 ||
        (home.tasks.english.reviewedToday || 0) > 0);
    const mathAttempts = daily?.totals.attempts || 0;
    const mathTask = (home.tasks.math.due || 0) > 0 || mathAttempts > 0;
    const chineseDone =
      chineseTask && (home.tasks.chinese.reviewedToday || 0) > 0;
    const englishDone =
      englishTask && (home.tasks.english.reviewedToday || 0) > 0;
    const mathDone = mathTask && mathAttempts > 0;
    return [
      {
        kind: "chinese",
        label: "语文",
        name: "语文字词",
        href: "/chinese",
        status: chineseDone ? "done" : chineseTask ? "pending" : "empty",
        progress: percent(
          chinesePlan?.masteredReviewCount || 0,
          chinesePlan?.totalWords || 0
        ),
        metrics: [
          {
            label: "今日新字词",
            value: chinesePlan ? chinesePlan.todayNewCount : "—"
          },
          {
            label: "待复习",
            value: chinesePlan ? chinesePlan.dueReviewCount : "—"
          },
          {
            label: "已掌握",
            value: chinesePlan ? chinesePlan.masteredReviewCount : "—"
          }
        ]
      },
      {
        kind: "math",
        label: "数学",
        name: "数学错题",
        href: "/math",
        status: mathDone ? "done" : mathTask ? "pending" : "empty",
        progress: percent(
          home.tasks.math.mastered || 0,
          home.tasks.math.total || 0
        ),
        metrics: [
          { label: "待复习错题", value: home.tasks.math.due || 0 },
          { label: "已复习", value: mathAttempts },
          { label: "已掌握", value: home.tasks.math.mastered || 0 }
        ]
      },
      {
        kind: "english",
        label: "英语",
        name: "英语单词",
        href: "/english",
        status: englishDone ? "done" : englishTask ? "pending" : "empty",
        progress: percent(
          englishPlan?.masteredReviewCount || 0,
          englishPlan?.totalWords || 0
        ),
        metrics: [
          {
            label: "今日单词任务",
            value: englishPlan ? englishPlan.todayNewCount : "—"
          },
          {
            label: "待复习",
            value: englishPlan ? englishPlan.dueReviewCount : "—"
          },
          {
            label: "已掌握",
            value: englishPlan ? englishPlan.masteredReviewCount : "—"
          }
        ]
      }
    ];
  });

  let completedToday = $derived(
    subjectViews.filter((subject) => subject.status === "done").length
  );
  let streakDays = $derived(activeStreak(home));

  function encouragement(kind: SubjectView["kind"]) {
    if (kind === "chinese") return "今天的字词完成了，读一遍再收尾。";
    if (kind === "math") return "错题复习完成，今天又弄懂了一点。";
    return "单词任务完成，记住的越来越多。";
  }

  onMount(() => {
    void loadHome();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadHome();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  });
</script>

<svelte:head>
  <title>小步学习 · 今日学习</title>
  <meta name="description" content="今日真实学习任务、进度和每日一句。" />
</svelte:head>

<div class="home-page">
  <header class="home-status" aria-label="今日学习概览">
    <div>
      <span class="metric-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8" />
          <path d="m8.5 12.2 2.2 2.2 4.8-5" />
        </svg>
      </span>
      <span>今日完成</span>
      <strong>{loading ? "–" : `${completedToday}/3`}</strong>
    </div>
    <div>
      <span class="metric-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M7 4v3M17 4v3M4 9h16M5 6h14a1 1 0 0 1 1 1v12H4V7a1 1 0 0 1 1-1Z" />
          <path d="m9.5 15 1.8 1.8 3.7-4" />
        </svg>
      </span>
      <span>连续学习</span>
      <strong>{loading ? "–" : `${streakDays} 天`}</strong>
    </div>
  </header>

  <section class="daily-quote" aria-labelledby="daily-quote-title">
    <span class="quote-stars" aria-hidden="true">
      <span class="star star-a"></span>
      <span class="star star-b"></span>
      <span class="star star-c"></span>
    </span>
    <div class="quote-heading">
      <span class="quote-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M3.5 5.5c2.8-1.7 5.6-1.7 8.5 0v14c-2.9-1.7-5.7-1.7-8.5 0v-14Z" />
          <path d="M12 5.5c2.9-1.7 5.7-1.7 8.5 0v14c-2.8-1.7-5.6-1.7-8.5 0v-14Z" />
          <path d="M6.5 9.5c1.4-.5 2.7-.4 4 .2M6.5 13c1.4-.5 2.7-.4 4 .2M13.5 9.7c1.3-.6 2.6-.7 4-.2M13.5 13.2c1.3-.6 2.6-.7 4-.2" />
        </svg>
      </span>
      <p class="eyebrow" id="daily-quote-title">每日一句</p>
    </div>
    <blockquote>{home?.quote || "正在读取今天的一句话…"}</blockquote>
  </section>

  {#if loadError}
    <section class="home-load-state" role="status">
      <p>{loadError}</p>
      <button class="secondary-button" type="button" onclick={loadHome}>
        重新加载
      </button>
    </section>
  {:else if loading}
    <section class="home-load-state" role="status">
      正在加载今日学习任务…
    </section>
  {:else}
    <section class="home-subjects" aria-label="学科任务">
      {#each subjectViews as subject}
        <SubjectCard
          kind={subject.kind}
          label={subject.label}
          name={subject.name}
          href={subject.href}
          status={subject.status}
          progress={subject.progress}
          metrics={subject.metrics}
          encouragement={subject.status === "done"
            ? encouragement(subject.kind)
            : ""}
        />
      {/each}
    </section>
  {/if}
</div>

<style>
  .home-page {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .home-status {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .home-status div {
    display: inline-flex;
    min-height: 40px;
    align-items: center;
    gap: 8px;
    padding: 0 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--card);
    box-shadow: var(--shadow-sm);
    font-size: 0.8rem;
  }

  .metric-icon {
    display: grid;
    width: 20px;
    height: 20px;
    place-items: center;
    color: var(--success-ink);
  }

  .metric-icon svg,
  .quote-icon svg {
    width: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .home-status strong {
    color: var(--ink);
    font-size: 1rem;
  }

  .daily-quote {
    position: relative;
    display: flex;
    min-height: 150px;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    overflow: hidden;
    padding: 24px 26px;
    border: 1px solid rgba(143, 208, 255, 0.45);
    border-radius: var(--radius-lg);
    background: linear-gradient(135deg, #e5f3ff 0%, #f7fbff 100%);
    box-shadow: 0 8px 24px rgba(31, 111, 166, 0.08);
  }

  .daily-quote::after {
    position: absolute;
    right: -34px;
    bottom: -46px;
    width: 150px;
    height: 150px;
    border: 2px solid rgba(143, 208, 255, 0.26);
    border-radius: 50%;
    content: "";
    pointer-events: none;
  }

  .quote-stars {
    position: absolute;
    top: 18px;
    right: 96px;
    display: block;
    pointer-events: none;
  }

  .star {
    position: absolute;
    background: #8fd0ff;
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

  .star-a {
    top: 0;
    right: 0;
    width: 16px;
    height: 16px;
    opacity: 0.55;
  }

  .star-b {
    top: 20px;
    right: 18px;
    width: 9px;
    height: 9px;
    opacity: 0.4;
  }

  .star-c {
    top: 34px;
    right: -12px;
    width: 6px;
    height: 6px;
    opacity: 0.3;
  }

  .quote-heading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .quote-icon {
    display: grid;
    width: 20px;
    height: 20px;
    place-items: center;
    color: var(--math-ink);
  }

  .daily-quote .eyebrow {
    margin: 0;
    color: var(--math-ink);
    letter-spacing: 0.08em;
  }

  .daily-quote blockquote {
    margin: 0;
    color: var(--ink);
    font-size: clamp(1.1rem, 1.8vw, 1.4rem);
    font-weight: 550;
    letter-spacing: -0.01em;
    line-height: 1.55;
    white-space: pre-line;
  }

  .home-subjects {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-auto-rows: 380px;
    gap: 18px;
  }

  .home-load-state {
    display: grid;
    min-height: 380px;
    place-items: center;
    align-content: center;
    gap: 16px;
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    color: var(--ink-soft);
    background: var(--card);
    box-shadow: var(--shadow-sm);
    text-align: center;
  }

  .home-load-state p {
    margin: 0;
  }

  :global(.site-shell.is-home main) {
    padding: 18px 0 28px;
  }

  :global(.site-shell.is-home .site-footer) {
    display: none;
  }

  @media (max-width: 1100px) {
    .home-subjects {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: 300px;
      gap: 10px;
    }

    .home-load-state {
      min-height: 300px;
    }
  }

  @media (max-width: 620px) {
    .home-page {
      gap: 10px;
    }

    .home-status {
      gap: 7px;
    }

    .home-status div {
      min-height: 31px;
      padding: 0 9px;
      font-size: 0.72rem;
    }

    .daily-quote {
      min-height: 110px;
      gap: 6px;
      padding: 14px 16px;
    }

    .daily-quote blockquote {
      font-size: 1.02rem;
      line-height: 1.55;
    }

    .home-subjects {
      grid-auto-rows: 268px;
    }

    .home-load-state {
      min-height: 268px;
    }

    :global(.site-shell.is-home .mobile-nav) {
      display: none;
    }

    :global(.site-shell.is-home main) {
      padding: 10px 0 24px;
    }
  }

  @media (max-height: 720px) and (min-width: 1101px) {
    .home-page {
      gap: 12px;
    }

    .daily-quote {
      min-height: 110px;
      gap: 4px;
      padding: 12px 16px;
    }

    .daily-quote blockquote {
      font-size: 1rem;
      line-height: 1.4;
    }

    .home-subjects {
      grid-auto-rows: 330px;
    }

    :global(.site-shell.is-home .topbar) {
      min-height: 62px;
    }
  }
</style>

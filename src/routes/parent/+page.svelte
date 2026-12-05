<script lang="ts">
  import { onMount } from "svelte";
  import ParentSubjectCard from "../../lib/components/ParentSubjectCard.svelte";
  import {
    bookMeta,
    getCurriculum,
    getSubjectTextbooks,
    getVocabSettings
  } from "../../lib/parent-settings";
  import { listQuestions } from "../../lib/question-bank";

  let mathQuestionCount = $state<number | null>(null);

  let chineseStatus = $state("待配置");
  let chineseSummary = $state("字词教材 · 学习计划");
  let mathStatus = $state("待配置");
  let mathSummary = $state("教材切换 · 错题映射");
  let englishStatus = $state("待配置");
  let englishSummary = $state("词汇管理 · 听写计划");

  onMount(() => {
    void Promise.all([
      getSubjectTextbooks("chinese"),
      getSubjectTextbooks("english"),
      getVocabSettings(),
      getCurriculum()
    ])
      .then(([books, englishBooks, settings, curriculum]) => {
        const current =
          books.textbooks.find(
            (book) => book.id === (settings.textbooks?.chinese ?? books.currentTextbookId)
          ) ?? null;
        if (current) {
          chineseStatus = "已配置";
          chineseSummary = `${current.name} · ${bookMeta(current)}`;
        }
        const english =
          englishBooks.textbooks.find(
            (book) => book.id === (settings.textbooks?.english ?? englishBooks.currentTextbookId)
          ) ?? null;
        if (english) {
          englishStatus = "已配置";
          englishSummary = `${english.name} · ${bookMeta(english)}`;
        }
        const math = curriculum.currentTextbook;
        if (math) {
          mathStatus = "已配置";
          mathSummary = `${math.displayName} · ${math.edition}`;
        }
      })
      .catch(() => {
        // 读取失败时保留中性的待配置状态，不展示猜测数据。
      });

    void listQuestions("math")
      .then((data) => {
        mathQuestionCount = data.total;
      })
      .catch(() => {
        mathQuestionCount = null;
      });
  });
</script>

<svelte:head>
  <title>家长中心 · 学习中心</title>
</svelte:head>

<section class="parent-page" aria-labelledby="parent-title">
  <header class="parent-heading">
    <h1 id="parent-title">家长中心</h1>
  </header>

  <div class="subject-grid">
    <ParentSubjectCard
      kind="chinese"
      label="语文"
      title="语文设置"
      summary={chineseSummary}
      status={chineseStatus}
      href="/parent/chinese"
    />
    <ParentSubjectCard
      kind="math"
      label="数学"
      title="数学设置"
      summary={mathSummary}
      status={mathStatus}
      href="/parent/math"
    />
    <ParentSubjectCard
      kind="english"
      label="英语"
      title="英语设置"
      summary={englishSummary}
      status={englishStatus}
      href="/parent/english"
    />
  </div>

  <a class="question-bank-entry" href="/parent/question-bank">
    <span class="entry-mark" aria-hidden="true">
      <span class="entry-sheet"></span>
      <span class="entry-sheet"></span>
    </span>
    <span class="entry-copy">
      <span class="entry-kicker">题库管理</span>
      <strong>查看和维护家里的题目</strong>
      <span class="entry-meta">
        {mathQuestionCount === null ? "读取数学题库中" : `数学 ${mathQuestionCount} 道`}
        <span class="entry-separator">·</span>
        手工录入 · 拍照导入 · 标签整理
      </span>
    </span>
    <span class="entry-subjects" aria-label="支持学科">
      <i class="dot dot-chinese"></i>
      <i class="dot dot-math"></i>
      <i class="dot dot-english"></i>
    </span>
    <span class="entry-arrow" aria-hidden="true">→</span>
  </a>
</section>

<style>
  .parent-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .parent-heading {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .parent-heading h1 {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(1.9rem, 3vw, 2.6rem);
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .subject-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(12px, 1.6vw, 18px);
  }

  .question-bank-entry {
    display: flex;
    align-items: center;
    gap: 16px;
    min-height: 104px;
    padding: 18px 20px;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    color: var(--ink);
    background:
      radial-gradient(circle at 96% 12%, rgba(255, 197, 96, 0.16), transparent 34%),
      var(--card);
    text-decoration: none;
  }

  .question-bank-entry:hover {
    border-color: rgba(180, 101, 28, 0.28);
  }

  .question-bank-entry:focus-visible {
    outline: 3px solid rgba(180, 101, 28, 0.25);
    outline-offset: 2px;
  }

  .entry-mark {
    position: relative;
    flex: none;
    width: 52px;
    height: 52px;
  }

  .entry-sheet {
    position: absolute;
    width: 38px;
    height: 46px;
    border: 1px solid rgba(180, 101, 28, 0.24);
    border-radius: 10px;
    background: #fff7ea;
  }

  .entry-sheet:first-child {
    top: 1px;
    left: 1px;
    transform: rotate(-6deg);
  }

  .entry-sheet:last-child {
    top: 5px;
    left: 10px;
    background:
      linear-gradient(180deg, transparent 8px, rgba(180, 101, 28, 0.16) 8px, rgba(180, 101, 28, 0.16) 10px, transparent 10px),
      linear-gradient(180deg, transparent 19px, rgba(180, 101, 28, 0.12) 19px, rgba(180, 101, 28, 0.12) 21px, transparent 21px),
      #fffdf8;
  }

  .entry-copy {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 5px;
  }

  .entry-kicker {
    color: var(--ink-soft);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.08em;
  }

  .entry-copy strong {
    font-family: var(--display);
    font-size: clamp(1.05rem, 1.4vw, 1.22rem);
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .entry-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    color: var(--ink-soft);
    font-size: 0.78rem;
  }

  .entry-separator {
    opacity: 0.5;
  }

  .entry-subjects {
    display: flex;
    flex: none;
    gap: 5px;
    padding-right: 4px;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
  }

  .dot-chinese {
    background: #ffc078;
  }

  .dot-math {
    background: #8fd0ff;
  }

  .dot-english {
    background: #93ddb4;
  }

  .entry-arrow {
    flex: none;
    color: #b4651c;
    font-size: 1.15rem;
  }

  @media (max-width: 900px) {
    .subject-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 620px) {
    .question-bank-entry {
      gap: 12px;
      padding: 15px;
    }

    .entry-mark {
      width: 44px;
      height: 44px;
    }

    .entry-sheet {
      width: 32px;
      height: 40px;
    }

    .entry-subjects {
      display: none;
    }
  }
</style>

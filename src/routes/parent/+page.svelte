<script lang="ts">
  import { onMount } from "svelte";
  import ParentSubjectCard from "../../lib/components/ParentSubjectCard.svelte";
  import {
    bookMeta,
    getCurriculum,
    getSubjectTextbooks,
    getVocabSettings
  } from "../../lib/parent-settings";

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

  @media (max-width: 900px) {
    .subject-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

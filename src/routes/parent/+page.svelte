<script lang="ts">
  import ParentSubjectCard from "../../lib/components/ParentSubjectCard.svelte";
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
      summary="字词训练 · 词书与学习计划"
      status="待配置"
    />
    <ParentSubjectCard
      kind="math"
      label="数学"
      title="数学设置"
      summary="错题练习 · 复习与目标"
      status="待配置"
    />
    <ParentSubjectCard
      kind="english"
      label="英语"
      title="英语设置"
      summary="词汇管理 · 听写计划"
      status="可配置"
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

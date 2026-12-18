<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    eyebrow,
    title,
    description,
    children,
    footer
  }: {
    eyebrow: string;
    title: string;
    description: string;
    children: Snippet;
    footer?: Snippet;
  } = $props();
</script>

<section class="auth-page" aria-labelledby="auth-title">
  <div class="auth-intro">
    <p class="auth-eyebrow">{eyebrow}</p>
    <h1 id="auth-title">{title}</h1>
    <p>{description}</p>
    <div class="auth-principles">
      <span>家庭数据彼此隔离</span>
      <span>孩子按自己的进度学习</span>
      <span>先学会，再挑战</span>
    </div>
  </div>

  <div class="auth-card">
    {@render children()}
  </div>

  {#if footer}
    <div class="auth-footer">{@render footer()}</div>
  {/if}
</section>

<style>
  .auth-page {
    display: grid;
    width: min(100%, 940px);
    min-height: calc(100dvh - 150px);
    margin: 0 auto;
    padding: clamp(28px, 6vw, 72px) 0 32px;
    grid-template-columns: minmax(0, 1fr) minmax(320px, 420px);
    align-items: center;
    gap: clamp(28px, 7vw, 84px);
  }

  .auth-intro h1 {
    max-width: 10ch;
    margin: 0 0 16px;
    font-family: var(--display);
    font-size: clamp(2.1rem, 5vw, 3.5rem);
    font-weight: 650;
    letter-spacing: -0.045em;
    line-height: 1.15;
  }

  .auth-intro > p:not(.auth-eyebrow) {
    max-width: 34rem;
    margin: 0;
    color: var(--ink-soft);
    font-size: 1.05rem;
  }

  .auth-eyebrow {
    margin: 0 0 12px;
    color: var(--english-ink);
    font-size: 0.88rem;
    font-weight: 700;
    letter-spacing: 0.12em;
  }

  .auth-principles {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 24px;
  }

  .auth-principles span {
    padding: 6px 12px;
    border-radius: var(--radius-pill);
    color: var(--ink-soft);
    background: var(--paper-deep);
    font-size: 0.88rem;
  }

  .auth-card {
    padding: clamp(22px, 4vw, 34px);
    border: 1px solid var(--line);
    border-radius: var(--radius-xl);
    background: var(--card);
    box-shadow: var(--shadow-lg);
  }

  .auth-footer {
    grid-column: 2;
    margin-top: -30px;
    color: var(--ink-soft);
    text-align: center;
    font-size: 0.9rem;
  }

  @media (max-width: 760px) {
    .auth-page {
      min-height: auto;
      padding-top: 24px;
      grid-template-columns: 1fr;
      gap: 22px;
    }

    .auth-intro {
      text-align: center;
    }

    .auth-intro h1 {
      max-width: none;
      margin-right: auto;
      margin-left: auto;
    }

    .auth-principles {
      justify-content: center;
    }

    .auth-footer {
      grid-column: 1;
      margin-top: -6px;
    }
  }
</style>

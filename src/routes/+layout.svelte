<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { browser } from "$app/env";
  import { page } from "$app/state";
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();

  const navItems = [
    { href: "/", label: "首页", icon: "home" },
    { href: "/profile", label: "我的", icon: "profile" }
  ] as const;

  let pathname = $derived(page.url.pathname);
  let isParent = $derived(pathname.startsWith("/parent"));

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  onMount(() => {
    if (
      browser &&
      import.meta.env.PROD &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker
        .register("/service-worker.js", { scope: "/" })
        .catch(() => undefined);
    }
  });
</script>

<svelte:head>
  <meta name="theme-color" content="#FFFBF5" />
</svelte:head>

<div
  class="site-shell"
  class:is-chinese={pathname === "/chinese"}
  class:is-english={pathname === "/english"}
  class:is-math={pathname.startsWith("/math")}
  class:is-home={pathname === "/"}
  class:is-parent={isParent}
>
  <header class="topbar">
    <a class="brand" href="/" aria-label="小步学习首页">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M6 9.5c3.2-2.2 6.5-2.2 10 0v14c-3.5-2.2-6.8-2.2-10 0v-14Z" />
          <path d="M16 9.5c3.5-2.2 6.8-2.2 10 0v14c-3.2-2.2-6.5-2.2-10 0v-14Z" />
          <path d="M11 14.5c1.6-.7 3-.5 4.2.2M11 18c1.6-.7 3-.5 4.2.2M17 14.7c1.2-.7 2.6-.9 4.2-.2M17 18.2c1.2-.7 2.6-.9 4.2-.2" />
        </svg>
      </span>
      <span>小步学习</span>
    </a>

    <nav class="desktop-nav" aria-label="主要导航">
      {#each navItems as item}
        <a
          href={item.href}
          class:active={isActive(item.href)}
          aria-current={isActive(item.href) ? "page" : undefined}
        >
          {item.label}
        </a>
      {/each}
    </nav>

    <a
      class="parent-link"
      href={isParent ? "/" : "/parent"}
      aria-label={isParent ? "返回学生端" : "进入家长入口"}
    >
      <svg class="parent-icon" viewBox="0 0 24 24" aria-hidden="true">
        {#if isParent}
          <path d="m9 5-6 6 6 6" />
          <path d="M3 11h13a5 5 0 0 1 5 5v3" />
        {:else}
          <path d="m4 10 8-6 8 6v9H4v-9Z" />
          <path d="M9 19v-5h6v5" />
        {/if}
      </svg>
      {isParent ? "返回学生端" : "家长入口"}
      {#if !isParent}
        <svg class="forward-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path d="m7.5 4.5 5 5.5-5 5.5" />
        </svg>
      {/if}
    </a>
  </header>

  <main>
    {@render children()}
  </main>

  <footer class="site-footer">
    <p>每天一点点，把会做的题变多。</p>
    <span>子鱼学习中心</span>
  </footer>

  <nav class="mobile-nav" aria-label="底部导航">
    {#each navItems as item}
      <a
        href={item.href}
        class:active={isActive(item.href)}
        aria-current={isActive(item.href) ? "page" : undefined}
      >
        <span class={`nav-icon nav-icon-${item.icon}`} aria-hidden="true">
          {#if item.icon === "home"}
            <svg viewBox="0 0 24 24">
              <path d="m4 10 8-6 8 6v9H4v-9Z" />
              <path d="M9.5 19v-5h5v5" />
            </svg>
          {:else}
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.2" />
              <path d="M5.5 20c.7-3.5 3-5.2 6.5-5.2s5.8 1.7 6.5 5.2" />
            </svg>
          {/if}
        </span>
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</div>

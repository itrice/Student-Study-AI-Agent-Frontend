<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import type { Snippet } from "svelte";
  import {
    authState,
    initializeAuth,
    logoutFamily,
    switchCurrentStudent
  } from "../lib/auth.svelte";

  let { children }: { children: Snippet } = $props();

  const navItems = [
    { href: "/", label: "首页", icon: "home" },
    { href: "/profile", label: "我的", icon: "profile" }
  ] as const;

  let pathname = $derived(page.url.pathname);
  let isPublic = $derived(
    pathname === "/login" || pathname === "/register"
  );
  let isParent = $derived(pathname.startsWith("/parent"));
  let redirecting = $state(false);
  let actionError = $state("");

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  function currentPath() {
    return `${pathname}${page.url.search}`;
  }

  async function handleStudentChange(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const studentId = Number(select.value);
    if (!Number.isInteger(studentId) || studentId <= 0) return;
    actionError = "";
    try {
      await switchCurrentStudent(studentId);
    } catch {
      actionError = authState.error || "切换孩子失败，请重试。";
    }
  }

  async function handleLogout() {
    actionError = "";
    await logoutFamily();
    await goto("/login", { replace: true });
  }

  onMount(() => {
    void initializeAuth();
    if (
      typeof window !== "undefined" &&
      import.meta.env.PROD &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker
        .register("/service-worker.js", { scope: "/" })
        .catch(() => undefined);
    }
  });

  $effect(() => {
    if (typeof window === "undefined" || redirecting) return;
    if (authState.status === "anonymous" && !isPublic) {
      redirecting = true;
      const target = encodeURIComponent(currentPath());
      void goto(`/login?redirect=${target}`, { replace: true }).finally(() => {
        redirecting = false;
      });
    } else if (authState.status === "authenticated" && isPublic) {
      redirecting = true;
      const requested = page.url.searchParams.get("redirect") || "/";
      const target =
        requested.startsWith("/") && !requested.startsWith("//")
          ? requested
          : "/";
      void goto(target, { replace: true }).finally(() => {
        redirecting = false;
      });
    }
  });
</script>

<svelte:head>
  <meta name="theme-color" content="#FFFBF5" />
</svelte:head>

<div
  class="site-shell"
  class:is-public={isPublic}
  class:is-chinese={pathname === "/chinese"}
  class:is-english={pathname === "/english"}
  class:is-math={pathname.startsWith("/math") || pathname === "/practice"}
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

    {#if authState.status === "authenticated" && !isPublic}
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

      <div class="header-actions">
        {#if authState.students.length > 0}
          <label class="student-switcher">
            <span>当前孩子</span>
            <select
              value={authState.currentStudent?.id || ""}
              onchange={handleStudentChange}
              disabled={authState.switchingStudent}
              aria-label="切换当前孩子"
            >
              {#each authState.students as student}
                <option value={student.id}>
                  {student.name} · {student.grade} 年级
                </option>
              {/each}
            </select>
          </label>
        {/if}

        <a
          class="parent-link"
          href={isParent ? "/" : "/parent"}
          aria-label={isParent ? "返回学生端" : "进入家长入口"}
        >
          {isParent ? "学生端" : "家长入口"}
        </a>

        <button class="logout-button" type="button" onclick={handleLogout}>
          退出
        </button>
      </div>
    {:else}
      <span></span>
      <div class="header-actions">
        {#if isPublic}
          <a class="parent-link" href="/">
            返回首页
          </a>
        {/if}
      </div>
    {/if}
  </header>

  <main>
    {#if isPublic}
      {@render children()}
    {:else if authState.status === "authenticated"}
      {#if actionError || authState.error}
        <p class="app-error" role="alert">{actionError || authState.error}</p>
      {/if}
      {#key authState.currentStudent?.id}
        {@render children()}
      {/key}
    {:else}
      <section class="app-loading" aria-live="polite">
        <span class="loading-dot" aria-hidden="true"></span>
        <p>
          {authState.status === "loading"
            ? "正在恢复家庭会话…"
            : authState.status === "anonymous"
              ? "正在前往家长登录…"
              : "正在准备学习空间…"}
        </p>
      </section>
    {/if}
  </main>

  {#if !isPublic}
    <footer class="site-footer">
      <p>每天一点点，把会做的题变多。</p>
      <span>{authState.family?.name || "子鱼学习中心"}</span>
    </footer>
  {/if}

  {#if authState.status === "authenticated" && !isPublic}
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
  {/if}
</div>

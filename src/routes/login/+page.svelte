<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import AuthPanel from "../../lib/components/AuthPanel.svelte";
  import { loginFamily } from "../../lib/auth.svelte";
  import type { ApiError } from "../../lib/api";

  let loginName = $state("");
  let password = $state("");
  let busy = $state(false);
  let errorMessage = $state("");

  function redirectTarget(): string {
    const target = page.url.searchParams.get("redirect") || "/";
    return target.startsWith("/") && !target.startsWith("//") ? target : "/";
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    errorMessage = "";
    try {
      await loginFamily({
        loginName: loginName.trim(),
        password
      });
      await goto(redirectTarget(), { replace: true });
    } catch (error) {
      errorMessage = (error as ApiError).message || "登录失败，请稍后重试。";
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>家长登录 · 小步学习</title>
  <meta name="description" content="登录家庭，为孩子开启今日学习。" />
</svelte:head>

<AuthPanel
  eyebrow="家长入口"
  title="回到孩子的学习现场"
  description="登录后可以切换当前孩子。学习记录、教材与听写计划只显示这个家庭授权的数据。"
>
  <form class="auth-form" onsubmit={submit}>
    <h2>家长登录</h2>
    <p class="form-hint">使用创建家庭时的家长登录名和密码。</p>

    {#if errorMessage}
      <p class="form-error" role="alert">{errorMessage}</p>
    {/if}

    <label>
      <span>家长登录名</span>
      <input
        name="loginName"
        autocomplete="username"
        bind:value={loginName}
        required
        disabled={busy}
      />
    </label>

    <label>
      <span>密码</span>
      <input
        type="password"
        name="password"
        autocomplete="current-password"
        bind:value={password}
        required
        disabled={busy}
      />
    </label>

    <button class="auth-submit" type="submit" disabled={busy}>
      {busy ? "正在登录…" : "登录家庭"}
    </button>
  </form>

  {#snippet footer()}
    已有邀请码？<a href="/register">创建家庭账号</a>
  {/snippet}
</AuthPanel>

<style>
  .auth-form {
    display: grid;
    gap: 16px;
  }

  .auth-form h2 {
    margin: 0;
    font-size: 1.3rem;
  }

  .form-hint {
    margin: -8px 0 0;
    color: var(--ink-soft);
    font-size: 0.9rem;
  }

  .form-error {
    margin: 0;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    color: #8a3e2e;
    background: var(--error-pale);
  }

  label {
    display: grid;
    gap: 6px;
    color: var(--ink-soft);
    font-size: 0.9rem;
    font-weight: 600;
  }

  input {
    width: 100%;
    min-height: 46px;
    padding: 0 13px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
    color: var(--ink);
    background: var(--paper);
    font-size: 1rem;
  }

  .auth-submit {
    min-height: 48px;
    margin-top: 4px;
    border: 0;
    border-radius: var(--radius-pill);
    color: var(--primary-ink);
    background: var(--primary);
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
  }

  .auth-submit:disabled {
    cursor: wait;
    opacity: 0.65;
  }

  :global(.auth-footer a) {
    color: var(--english-ink);
    font-weight: 700;
  }
</style>

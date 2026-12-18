<script lang="ts">
  import { goto } from "$app/navigation";
  import AuthPanel from "../../lib/components/AuthPanel.svelte";
  import { registerFamily } from "../../lib/auth.svelte";
  import type { ApiError } from "../../lib/api";

  let inviteCode = $state("");
  let familyName = $state("");
  let loginName = $state("");
  let password = $state("");
  let childName = $state("");
  let childGrade = $state(5);
  let busy = $state(false);
  let errorMessage = $state("");

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    errorMessage = "";
    try {
      await registerFamily({
        inviteCode: inviteCode.trim(),
        familyName: familyName.trim(),
        loginName: loginName.trim(),
        password,
        childName: childName.trim(),
        childGrade: Number(childGrade)
      });
      await goto("/", { replace: true });
    } catch (error) {
      errorMessage =
        (error as ApiError).message || "注册失败，请检查邀请码和填写内容。";
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>创建家庭账号 · 小步学习</title>
  <meta name="description" content="使用邀请码创建家庭和第一位孩子的档案。" />
</svelte:head>

<AuthPanel
  eyebrow="邀请注册"
  title="建立一个属于你们的家庭空间"
  description="邀请码由平台发放。完成注册后，第一位孩子档案会与这个家庭绑定。"
>
  <form class="auth-form" onsubmit={submit}>
    <h2>创建家庭账号</h2>

    {#if errorMessage}
      <p class="form-error" role="alert">{errorMessage}</p>
    {/if}

    <label class="wide">
      <span>邀请码</span>
      <input
        name="inviteCode"
        autocomplete="off"
        bind:value={inviteCode}
        required
        disabled={busy}
      />
    </label>

    <label class="wide">
      <span>家庭名称</span>
      <input
        name="familyName"
        autocomplete="organization"
        bind:value={familyName}
        required
        disabled={busy}
      />
    </label>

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
        autocomplete="new-password"
        bind:value={password}
        required
        disabled={busy}
      />
    </label>

    <label>
      <span>孩子姓名</span>
      <input
        name="childName"
        autocomplete="off"
        bind:value={childName}
        required
        disabled={busy}
      />
    </label>

    <label>
      <span>当前年级</span>
      <select name="childGrade" bind:value={childGrade} disabled={busy}>
        {#each Array.from({ length: 9 }, (_, index) => index + 1) as grade}
          <option value={grade}>{grade} 年级</option>
        {/each}
      </select>
    </label>

    <button class="auth-submit wide" type="submit" disabled={busy}>
      {busy ? "正在创建…" : "创建家庭并开始"}
    </button>
  </form>

  {#snippet footer()}
    已经有账号？<a href="/login">直接登录</a>
  {/snippet}
</AuthPanel>

<style>
  .auth-form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .auth-form h2,
  .wide,
  .form-error {
    grid-column: 1 / -1;
  }

  .auth-form h2 {
    margin: 0 0 2px;
    font-size: 1.3rem;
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

  input,
  select {
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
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

  @media (max-width: 460px) {
    .auth-form {
      grid-template-columns: 1fr;
    }

    .auth-form h2,
    .wide,
    .form-error {
      grid-column: 1;
    }
  }
</style>

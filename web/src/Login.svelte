<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { i18n, LOCALES } from './lib/locale.svelte';
  import { session } from './lib/session.svelte';
  import { ApiError } from './lib/api';
  import { errorMessage } from './lib/errors';
  import LoginBird from './LoginBird.svelte';
  import Logo from './Logo.svelte';
  import { brand } from './lib/brand.svelte';
  import { isBareAddress } from './lib/compose';
  import { loadMailbox } from './lib/inside';
  import ThemeSwitch from './ThemeSwitch.svelte';

  const t = $derived(i18n.t);

  const demo = import.meta.env.MODE === 'demo';
  let email = $state(demo ? 'alex@golub.example' : '');
  // a long random-looking password, so browsers don't flag it as weak or breached and ask to change it
  let password = $state(demo ? 'Golub-demo-7rQ!x9Lp#2026' : '');
  let busy = $state(false);
  let hideEyes = $state(false);
  let error = $state(takeUrlError());

  // SSO failures arrive as ?error=code; show once, then clean the URL.
  function takeUrlError(): string {
    const url = new URL(location.href);
    const code = url.searchParams.get('error') ?? '';
    if (code) {
      url.searchParams.delete('error');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    return code;
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    // The browser's own check accepts addresses without a dot in the domain, such as name@host.
    if (!isBareAddress(email)) {
      error = 'auth.invalid_email';
      return;
    }
    busy = true;
    error = '';
    try {
      await session.login(email.trim(), password);
      password = '';
    } catch (err) {
      error = err instanceof ApiError ? err.code : 'unknown';
    } finally {
      busy = false;
    }
  }

  // the mailbox code loads while the login page sits idle, so signing in only waits for the inbox data
  $effect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
    idle(() => void loadMailbox());
  });
</script>

<div class="screen">
  <main>
    <div class="brand" role="img" aria-label={brand.name}>
      {#if brand.logo}
        <Logo size={72} />
      {:else}
        <LoginBird mode={hideEyes ? (password ? 'cover' : 'peek') : 'open'} />
      {/if}
    </div>
    <form class="card" onsubmit={submit} data-testid="login-form">
      <h1>{t('login.title')}</h1>
      {#if demo}
        <p class="demo-hint" data-testid="demo-hint">{t('demo.login_hint')}</p>
      {/if}
      {#if error}
        <p class="error" role="alert" data-testid="login-error">{errorMessage(t, error)}</p>
      {/if}
      <label>
        <span>{t('login.email')}</span>
        <input
          class="input"
          type="email"
          name="email"
          autocomplete="username"
          required
          bind:value={email}
          oninput={() => loadMailbox()}
        />
      </label>
      <label>
        <span>{t('login.password')}</span>
        <input
          class="input"
          type="password"
          name="password"
          autocomplete="current-password"
          required
          bind:value={password}
          onfocus={() => (hideEyes = true)}
          onblur={() => (hideEyes = false)}
        />
      </label>
      <button class="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('login.submitting') : t('login.submit')}
      </button>
    </form>
    <select
      class="input language"
      value={i18n.locale}
      onchange={(e) => i18n.set(e.currentTarget.value)}
      aria-label={t('settings.language')}
      data-testid="lang-select"
    >
      {#each LOCALES as l (l)}
        <option value={l}>{t(`language.${l}`)}</option>
      {/each}
    </select>
  </main>
  <footer>
    <ThemeSwitch />
    <a class="project" href="https://github.com/stefanpejcic/Golub" target="_blank" rel="noopener noreferrer" data-testid="login-project">
      {t('login.project')}
    </a>
  </footer>
</div>

<style>
  /* The login page stays on system fonts so it does not wait for, or swap to, the web font. */
  .screen {
    font-family: var(--font-system);
    display: flex;
    flex-direction: column;
    min-block-size: 100vh;
    box-sizing: border-box;
    border-block-start: 3px solid transparent;
    border-image: var(--band) 1;
    /* a soft glow of the accent behind the card, like the hero on golubmail.com */
    background:
      radial-gradient(40rem 24rem at 50% 40%, color-mix(in srgb, var(--color-accent) 10%, transparent), transparent 70%),
      var(--color-surface);
  }
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-4);
    padding: var(--space-4);
  }
  .brand {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    font-size: 1.5rem;
    font-weight: 600;
  }
  .card {
    inline-size: min(100%, 24rem);
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    background: var(--color-surface-raised);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow);
  }
  h1 {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font-weight: 500;
  }
  .btn-primary {
    padding-block: 0.5rem;
  }
  .language {
    inline-size: auto;
    margin-block-start: calc(-1 * var(--space-2));
    padding-block: 0.3rem;
    color: var(--color-text-muted);
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    cursor: pointer;
  }
  .error {
    margin: 0;
    color: var(--color-danger);
  }
  .demo-hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: 0.875rem;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3);
  }
  .project {
    font-size: 0.85rem;
    color: var(--color-text-muted);
    text-decoration: none;
  }
  .project:hover {
    color: var(--color-text);
    text-decoration: underline;
  }
</style>

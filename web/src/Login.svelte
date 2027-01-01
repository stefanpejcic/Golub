<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import '@fontsource-variable/geist';
  import { i18n, LOCALES } from './lib/locale.svelte';
  import { session } from './lib/session.svelte';
  import { ApiError } from './lib/api';
  import { errorMessage } from './lib/errors';
  import LoginBird from './LoginBird.svelte';
  import Logo from './Logo.svelte';
  import MailArt from './MailArt.svelte';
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
  <div class="side">
    <div class="brand" role="img" aria-label={brand.name}>
      <Logo size={34} />
      {#if !brand.logo}<span aria-hidden="true">{brand.name}</span>{/if}
    </div>
    <main>
      <form onsubmit={submit} data-testid="login-form">
        <h1>{t('login.title')}<span class="stop" class:bad={error} aria-hidden="true"></span></h1>
        <!-- the place of the message is always there, so the fields don't move -->
        <div class="message">
          {#if error}
            <p class="error" role="alert" data-testid="login-error">{errorMessage(t, error)}</p>
          {:else if demo}
            <p data-testid="demo-hint">{t('demo.login_hint')}</p>
          {/if}
        </div>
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
    </main>
    <footer>
      <a class="project" href="https://github.com/stefanpejcic/Golub" target="_blank" rel="noopener noreferrer" data-testid="login-project">
        {t('login.project')}
      </a>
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
      <ThemeSwitch />
    </footer>
  </div>
  <!-- the box lights up letter by letter while someone signs in -->
  <div class="stage on-dark">
    <div class="scene">
      <MailArt lit={Math.min(8, password.length)} on={busy || password.length > 0} />
      {#if !brand.logo}
        <div class="bird"><LoginBird mode={hideEyes ? (password ? 'cover' : 'peek') : 'open'} size={128} /></div>
      {/if}
    </div>
  </div>
</div>

<style>
  .screen {
    display: grid;
    grid-template-columns: 42% minmax(0, 1fr);
    min-block-size: 100svh;
    background: var(--color-bg);
  }
  .side {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    padding: 2.3rem clamp(1.75rem, 4vw, 4.5rem);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    font-size: 1.3rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  main {
    display: flex;
    flex: 1;
    align-items: center;
    padding-block: 2rem;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 1.3rem;
    inline-size: 100%;
    max-inline-size: 27rem;
  }
  h1 {
    margin: 0;
    font-size: clamp(2.6rem, 4.2vw, 3.9rem);
    line-height: 1.02;
    font-weight: 600;
    letter-spacing: -0.05em;
    text-wrap: balance;
  }
  :global([dir='rtl']) h1 {
    letter-spacing: 0;
  }
  .stop {
    color: var(--color-accent);
  }
  .stop::after {
    content: '.';
  }
  .stop.bad {
    color: var(--color-danger);
  }
  .message {
    min-block-size: 3.2rem;
    line-height: 1.6rem;
    color: var(--color-text-muted);
  }
  .message p {
    margin: 0;
  }
  .error {
    padding-inline-start: 0.85rem;
    color: var(--color-text);
    border-inline-start: 2px solid var(--color-danger);
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    font-weight: 500;
  }
  form .input,
  .btn-primary {
    block-size: 48px;
    font-size: 1.07rem;
    border-radius: 10px;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }
  .project {
    margin-inline-end: auto;
    color: var(--color-text-muted);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .project:hover {
    color: var(--color-text);
  }
  .language {
    inline-size: auto;
    padding-block: 0.35rem;
    color: var(--color-text-muted);
    background: transparent;
    border-color: transparent;
    cursor: pointer;
  }
  .stage {
    position: sticky;
    inset-block-start: var(--gap);
    display: grid;
    place-items: center;
    block-size: calc(100svh - 2 * var(--gap));
    margin: var(--gap);
    margin-inline-start: 0;
    overflow: hidden;
    background: var(--stage);
    border-radius: var(--radius-panel);
  }
  .scene {
    position: relative;
    inline-size: min(112%, 66rem);
  }
  .scene :global(.art) {
    inline-size: 100%;
    block-size: auto;
  }
  /* the pigeon stands on the near edge of the box */
  .bird {
    position: absolute;
    inset-block-start: 17%;
    left: 15%;
    inline-size: 23%;
  }
  .bird :global(svg) {
    inline-size: 100%;
    block-size: auto;
  }
  @media (max-width: 73rem) {
    .screen {
      display: flex;
      flex-direction: column-reverse;
      justify-content: flex-end;
    }
    .side {
      flex: 1;
      padding: 1.5rem 1.7rem;
    }
    main {
      align-items: flex-start;
      padding-block: 1.75rem;
    }
    form {
      max-inline-size: none;
      gap: 1.1rem;
    }
    .stage {
      position: relative;
      inset: auto;
      block-size: 15rem;
      margin: var(--gap) var(--gap) 0;
    }
    .scene {
      inline-size: 29rem;
    }
  }
</style>

<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
  import { i18n } from '../lib/locale.svelte';
  import { route } from '../lib/route.svelte';
  import { settings } from '../lib/settings.svelte';
  import PrefsSection from './PrefsSection.svelte';
  import FoldersSection from './FoldersSection.svelte';
  import ListEditor from './ListEditor.svelte';
  import About from '../About.svelte';
  import ShortcutsSection from './ShortcutsSection.svelte';
  import PgpSection from './PgpSection.svelte';
  import PageHead from '../PageHead.svelte';

  const t = $derived(i18n.t);
  const section = $derived(route.settingsSection ?? 'general');
</script>

<div class="page" data-testid="settings">
  <PageHead title={t(`settings.section.${section}`)} testid="settings-title" />
  <div class="body" aria-busy={!settings.loaded}>
    {#if !settings.loaded}
      <span></span>
    {:else if section === 'folders'}
      <FoldersSection />
    {:else if section === 'identities' || section === 'responses'}
      {#key section}
        <ListEditor kind={section} />
      {/key}
    {:else if section === 'about'}
      <About />
    {:else if section === 'shortcuts'}
      <ShortcutsSection />
    {:else if section === 'pgp'}
      <PgpSection />
    {:else}
      <PrefsSection {section} />
    {/if}
  </div>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
  }
  .body {
    flex: 1;
    overflow-y: auto;
    padding: 1.5rem 2.75rem 3rem;
  }
  @media (max-width: 48rem) {
    .body {
      padding: var(--space-3) var(--space-4) 7rem;
    }
  }
</style>

// SPDX-License-Identifier: GPL-3.0-or-later
// kept apart from the store so the demo service worker can use it without the Svelte runtime

import type { Settings } from './settings.svelte';

export const DEFAULTS: Settings = {
  pageSize: 50,
  sortBy: 'date',
  sortDesc: true,
  threads: false,
  prettyDates: true,
  refreshInterval: 60,
  markRead: 'immediately',
  markReadDelay: 3,
  preferPlain: false,
  darkMessages: true,
  remoteImages: 'ask',
  showAddresses: true,
  composeHtml: true,
  replyPosition: 'above',
  forwardMode: 'inline',
  signatureOnReply: true,
  spellCheck: true,
  collectRecipients: true,
  draftAutosave: 60,
  deleteMode: 'trash',
  emptyTrashOnLogout: false,
  identities: [],
  responses: [],
};

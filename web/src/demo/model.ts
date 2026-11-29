// SPDX-License-Identifier: GPL-3.0-or-later

import type { Address } from '../lib/format';
import type { Settings } from '../lib/settings.svelte';
import type { Book } from '../lib/contacts.svelte';
import type { KeyInfo } from '../lib/pgp';

export interface DemoAttachment {
  id: string;
  filename: string;
  contentType: string;
  // base64, so the whole state stays plain JSON
  data: string;
  inline?: boolean;
}

export interface DemoMessage {
  uid: number;
  folder: string;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  subject: string;
  from: Address[];
  to: Address[];
  cc: Address[];
  replyTo: Address[];
  date: string;
  seen: boolean;
  flagged: boolean;
  answered: boolean;
  forwarded?: boolean;
  priority: number;
  text: string;
  html?: string;
  unsubscribe?: { mailto?: string; url?: string; oneClick?: boolean };
  receiptTo?: string;
  attachments: DemoAttachment[];
}

export interface DemoFolder {
  name: string;
  special?: string;
  subscribed: boolean;
  uidNext: number;
}

export interface DemoState {
  version: number;
  session: { email: string; locale: string; theme: string } | null;
  folders: DemoFolder[];
  messages: DemoMessage[];
  settings: Settings;
  contacts: Book;
  keys: KeyInfo[];
}

export const STATE_VERSION = 1;
export const DEMO_EMAIL = 'alex@golub.example';
export const DEMO_NAME = 'Alex Rivera';

// SPDX-License-Identifier: GPL-3.0-or-later

import PostalMime from 'postal-mime';
import type { Address } from '../lib/format';
import type { DemoAttachment, DemoMessage } from './model';

function addrList(list: Address[]): string {
  return list.map((a) => (a.name ? `"${a.name.replace(/["\\]/g, '\\$&')}" <${a.address}>` : a.address)).join(', ');
}

function encodeHeader(v: string): string {
  return /^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${toBase64(new TextEncoder().encode(v))}?=`;
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(data: string): Uint8Array<ArrayBuffer> {
  const s = atob(data);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function wrap(b64: string): string {
  return b64.replace(/.{1,76}/g, '$&\r\n');
}

function headerBlock(m: DemoMessage): string[] {
  const h = [
    `Message-ID: ${m.messageId}`,
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `From: ${encodeHeader(addrList(m.from))}`,
    `To: ${encodeHeader(addrList(m.to))}`,
  ];
  if (m.cc.length) h.push(`Cc: ${encodeHeader(addrList(m.cc))}`);
  h.push(`Subject: ${encodeHeader(m.subject)}`);
  if (m.inReplyTo) h.push(`In-Reply-To: ${m.inReplyTo}`);
  if (m.references?.length) h.push(`References: ${m.references.join(' ')}`);
  if (m.priority !== 3) h.push(`X-Priority: ${m.priority}`);
  if (m.receiptTo) h.push(`Disposition-Notification-To: ${m.receiptTo}`);
  if (m.unsubscribe?.url || m.unsubscribe?.mailto) {
    const parts = [m.unsubscribe.mailto && `<mailto:${m.unsubscribe.mailto}>`, m.unsubscribe.url && `<${m.unsubscribe.url}>`].filter(Boolean);
    h.push(`List-Unsubscribe: ${parts.join(', ')}`);
  }
  h.push('MIME-Version: 1.0');
  return h;
}

function textPart(type: string, body: string): string {
  return `Content-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(toBase64(new TextEncoder().encode(body)))}`;
}

// build writes a plain MIME message; it only has to be good enough to read and to export
export function build(m: DemoMessage): string {
  const headers = headerBlock(m);
  let body = textPart('text/plain', m.text);
  if (m.html) body = `Content-Type: multipart/alternative; boundary="alt"\r\n\r\n--alt\r\n${body}--alt\r\n${textPart('text/html', m.html)}--alt--\r\n`;
  if (m.attachments.length) {
    const parts = m.attachments.map(
      (a) =>
        `Content-Type: ${a.contentType}; name="${a.filename}"\r\nContent-Disposition: attachment; filename="${a.filename}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(a.data)}`,
    );
    body = `Content-Type: multipart/mixed; boundary="mixed"\r\n\r\n--mixed\r\n${body}${parts.map((p) => `--mixed\r\n${p}`).join('')}--mixed--\r\n`;
  }
  return headers.join('\r\n') + '\r\n' + body;
}

export function headersOf(m: DemoMessage): string {
  const raw = build(m);
  return raw.slice(0, raw.indexOf('\r\n\r\n'));
}

function addresses(list: { name?: string; address?: string; group?: { name?: string; address?: string }[] }[] | undefined): Address[] {
  const out: Address[] = [];
  for (const a of list ?? []) {
    for (const x of a.group ?? [a]) if (x.address) out.push(x.name ? { name: x.name, address: x.address } : { address: x.address });
  }
  return out;
}

// parse turns an imported message into the demo shape; uid and folder are filled in by the caller
export async function parse(raw: string | Uint8Array): Promise<Omit<DemoMessage, 'uid' | 'folder'>> {
  const p = await PostalMime.parse(raw);
  const attachments: DemoAttachment[] = p.attachments.map((a, i) => {
    const content = typeof a.content === 'string' ? new TextEncoder().encode(a.content) : new Uint8Array(a.content);
    return { id: String(i + 2), filename: a.filename || 'attachment', contentType: a.mimeType || 'application/octet-stream', data: toBase64(content) };
  });
  const date = p.date ? new Date(p.date) : new Date();
  return {
    messageId: p.messageId || `<imported.${Date.now()}.${Math.random().toString(36).slice(2)}@demo.golub.example>`,
    inReplyTo: p.inReplyTo,
    references: p.references?.split(/\s+/).filter(Boolean),
    subject: p.subject ?? '',
    from: addresses(p.from ? [p.from] : []),
    to: addresses(p.to),
    cc: addresses(p.cc),
    replyTo: addresses(p.replyTo),
    date: (isNaN(date.getTime()) ? new Date() : date).toISOString(),
    seen: true,
    flagged: false,
    answered: false,
    priority: 3,
    text: p.text ?? '',
    html: p.html || undefined,
    attachments,
  };
}

export function splitMbox(text: string): string[] {
  if (!/^From /.test(text)) return [text];
  return text
    .split(/^From .*\r?\n/m)
    .filter((s) => s.trim())
    .map((s) => s.replace(/^>(>*From )/gm, '$1'));
}

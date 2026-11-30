// SPDX-License-Identifier: GPL-3.0-or-later
// Everything here is made up: people, companies and addresses use reserved example domains.

import type { Address } from '../lib/format';
import { DEFAULTS } from '../lib/settings-defaults';
import { PHOTO_PNG, REPORT_PDF } from './files';
import { DEMO_EMAIL, DEMO_NAME, STATE_VERSION, type DemoAttachment, type DemoFolder, type DemoMessage, type DemoState } from './model';

const me: Address = { name: DEMO_NAME, address: DEMO_EMAIL };
const maya: Address = { name: 'Maya Chen', address: 'maya.chen@example.com' };
const jordan: Address = { name: 'Jordan Blake', address: 'jordan@example.org' };
const priya: Address = { name: 'Priya Natarajan', address: 'priya@brightfield.example' };
const marko: Address = { name: 'Marko Jovanović', address: 'marko@example.net' };
const sam: Address = { name: 'Sam Okafor', address: 'sam.okafor@brightfield.example' };
const lena: Address = { name: 'Lena Fischer', address: 'lena@example.com' };
const golub: Address = { name: 'Golub', address: 'hello@golub.example' };
const ci: Address = { name: 'Build bot', address: 'builds@ci.example.com' };
const hosting: Address = { name: 'Cloudberry Hosting', address: 'billing@cloudberry.example' };
const weekly: Address = { name: 'The Weekly Byte', address: 'news@weeklybyte.example' };
const parcel: Address = { name: 'Parcelwise', address: 'updates@parcelwise.example' };
const spammer: Address = { name: 'Prize Department', address: 'winner@lucky-draw.example' };

export function b64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

const photo = (name = 'sunset.png'): DemoAttachment => ({ id: '2', filename: name, contentType: 'image/png', data: PHOTO_PNG });
const pdf = (name: string): DemoAttachment => ({ id: '2', filename: name, contentType: 'application/pdf', data: REPORT_PDF });
const textFile = (id: string, name: string, type: string, body: string): DemoAttachment => ({ id, filename: name, contentType: type, data: b64(body) });

interface Spec {
  folder: string;
  from: Address;
  to?: Address[];
  cc?: Address[];
  subject: string;
  hours: number;
  text: string;
  html?: string;
  seen?: boolean;
  flagged?: boolean;
  answered?: boolean;
  priority?: number;
  attachments?: DemoAttachment[];
  id?: string;
  reply?: string;
  unsubscribe?: DemoMessage['unsubscribe'];
  receiptTo?: string;
}

const welcomeHtml = `<div style="max-width:560px;margin:0 auto;font-family:system-ui,sans-serif;color:#1b1f24">
<div style="background:#00384a;color:#fff;border-radius:12px 12px 0 0;padding:28px 28px 22px">
<div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#7fd8ee">Demo mailbox</div>
<h1 style="margin:6px 0 0;font-size:26px">Welcome to Golub</h1>
</div>
<div style="height:5px;background:linear-gradient(90deg,#00add8 0 20%,#34d399 20% 40%,#a78bfa 40% 60%,#f97316 60% 80%,#facc15 80% 100%)"></div>
<div style="border:1px solid #d5d8de;border-top:0;border-radius:0 0 12px 12px;padding:22px 28px">
<p>This is a live copy of the Golub interface running entirely in your browser. Nothing here is sent anywhere, and every change you make stays on this device.</p>
<p style="margin-bottom:6px"><strong>Things to try</strong></p>
<ul style="margin-top:0;padding-left:20px;line-height:1.7">
<li>Reply to the <em>Weekend hiking trip</em> thread, then turn on threads in Settings</li>
<li>Write a message to yourself: it shows up in Sent and in the Inbox</li>
<li>Search with filters, flag, move, archive, and undo</li>
<li>Switch dark mode and language from the menu</li>
<li>Open the PDF and photo attachments in the preview</li>
</ul>
<p>Use <strong>Reset demo</strong> in the bottom corner to start over.</p>
<p style="color:#5b6370;font-size:13px;margin-bottom:0">Golub is free software under GPL-3.0. Run it next to any IMAP and SMTP server.</p>
</div></div>`;

const newsletterHtml = `<div style="max-width:600px;margin:0 auto;font-family:Georgia,serif;color:#222">
<div style="border-bottom:3px solid #222;padding:12px 0;display:flex;justify-content:space-between">
<span style="font-size:24px;font-weight:bold">The Weekly Byte</span><span style="font-family:system-ui,sans-serif;font-size:12px;color:#666;align-self:end">Issue #142</span></div>
<h2 style="font-size:20px;margin:22px 0 6px">Why small tools keep winning</h2>
<p style="line-height:1.6">A single binary, no database and a config made of environment variables. This week we look at why ops teams keep reaching for boring, stateless software, and what it costs to run the alternatives.</p>
<h2 style="font-size:20px;margin:22px 0 6px">Reading list</h2>
<ol style="line-height:1.7;font-family:system-ui,sans-serif;font-size:15px">
<li>Caching IMAP SORT results without a database</li>
<li>Designing dark mode with tokens instead of overrides</li>
<li>Three plural forms: localizing for Serbian</li>
</ol>
<table style="width:100%;border-collapse:collapse;margin:20px 0;font-family:system-ui,sans-serif;font-size:14px">
<tr style="background:#f3f4f6"><th style="text-align:left;padding:8px">Benchmark</th><th style="text-align:right;padding:8px">p50</th><th style="text-align:right;padding:8px">p95</th></tr>
<tr><td style="padding:8px;border-top:1px solid #e5e7eb">Open inbox, 50k messages</td><td style="text-align:right;padding:8px;border-top:1px solid #e5e7eb">96 ms</td><td style="text-align:right;padding:8px;border-top:1px solid #e5e7eb">180 ms</td></tr>
<tr><td style="padding:8px;border-top:1px solid #e5e7eb">Open message</td><td style="text-align:right;padding:8px;border-top:1px solid #e5e7eb">41 ms</td><td style="text-align:right;padding:8px;border-top:1px solid #e5e7eb">88 ms</td></tr>
</table>
<p style="font-family:system-ui,sans-serif;font-size:12px;color:#777;border-top:1px solid #ddd;padding-top:12px">You get this because you signed up at weeklybyte.example. Unsubscribe any time.</p>
</div>`;

const parcelHtml = `<div style="max-width:520px;margin:0 auto;font-family:system-ui,sans-serif;color:#1b1f24">
<h2 style="margin:0 0 4px">Your package is on the way</h2>
<p style="color:#5b6370;margin-top:0">Order #PW-48213 · Estimated delivery: tomorrow, 9:00–13:00</p>
<div style="display:flex;gap:6px;margin:18px 0">
<div style="flex:1;height:6px;border-radius:3px;background:#1f9d55"></div><div style="flex:1;height:6px;border-radius:3px;background:#1f9d55"></div><div style="flex:1;height:6px;border-radius:3px;background:#1f9d55"></div><div style="flex:1;height:6px;border-radius:3px;background:#d5d8de"></div></div>
<table style="width:100%;font-size:14px;border-collapse:collapse"><tr><td style="padding:6px 0">Mechanical keyboard, 75%</td><td style="text-align:right">1</td></tr>
<tr><td style="padding:6px 0">USB-C cable, braided</td><td style="text-align:right">2</td></tr></table>
<p style="font-size:12px;color:#777;margin-top:24px">This is an automated message from a fictional shop used in the Golub demo.</p></div>`;

const invoiceHtml = `<div style="max-width:520px;margin:0 auto;font-family:system-ui,sans-serif;color:#1b1f24">
<p>Hi Alex,</p><p>Thanks for your payment. Your receipt for <strong>November</strong> is attached.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">
<tr><td style="padding:8px;border-bottom:1px solid #e5e7eb">VPS, 2 vCPU / 4 GB</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right">€9.00</td></tr>
<tr><td style="padding:8px;border-bottom:1px solid #e5e7eb">Backups</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right">€1.80</td></tr>
<tr><td style="padding:8px;font-weight:bold">Total</td><td style="padding:8px;text-align:right;font-weight:bold">€10.80</td></tr></table>
<p style="color:#5b6370;font-size:13px">Cloudberry Hosting is a fictional company.</p></div>`;

const specs: Spec[] = [
  {
    folder: 'INBOX', from: golub, subject: 'Welcome to the Golub demo', hours: 0.2, flagged: true, seen: false,
    text: 'This is a live copy of the Golub interface running in your browser. Nothing is sent anywhere.', html: welcomeHtml,
  },
  {
    id: 'hike-1', folder: 'INBOX', from: maya, to: [me, jordan], subject: 'Weekend hiking trip', hours: 70, seen: true, answered: true,
    text: 'Hi both,\n\nThe forecast looks great for Saturday. I was thinking we take the ridge trail, start at 8 from the north parking lot and have lunch at the lake.\n\nWho is driving?\n\nMaya',
  },
  {
    id: 'hike-2', reply: 'hike-1', folder: 'Sent', from: me, to: [maya, jordan], subject: 'Re: Weekend hiking trip', hours: 66, seen: true,
    text: 'I can drive, there is room for four. Should we bring the small stove for coffee?\n\nAlex\n\nOn Wednesday, Maya Chen wrote:\n> The forecast looks great for Saturday. I was thinking we take the ridge trail,\n> start at 8 from the north parking lot and have lunch at the lake.',
  },
  {
    id: 'hike-3', reply: 'hike-2', folder: 'INBOX', from: jordan, to: [me, maya], subject: 'Re: Weekend hiking trip', hours: 60, seen: true,
    text: 'Yes to the stove. I will bring sandwiches.\n\nJordan',
  },
  {
    id: 'hike-4', reply: 'hike-3', folder: 'INBOX', from: maya, to: [me, jordan], subject: 'Re: Weekend hiking trip', hours: 3, seen: false,
    text: 'What a day! Here is the photo from the lake, the light was unreal.\n\nSame time next month?\n\nMaya', attachments: [photo('lake-sunset.png')],
  },
  {
    folder: 'INBOX', from: priya, to: [me], cc: [sam], subject: 'Q3 report draft for review', hours: 5, seen: false, flagged: true,
    text: 'Hi Alex,\n\nAttached is the draft of the Q3 report and the raw numbers. Could you look at the charts section before Friday? Sam already checked the figures.\n\nThanks,\nPriya',
    attachments: [
      pdf('q3-report-draft.pdf'),
      textFile('3', 'q3-numbers.csv', 'text/csv', 'month,signups,active,churn\nJuly,1240,15200,2.1%\nAugust,1385,16650,1.9%\nSeptember,1510,18400,1.7%\n'),
    ],
  },
  {
    folder: 'INBOX', from: ci, to: [me], subject: '[golub-site] Build failed on main', hours: 8, seen: false, priority: 2,
    text: 'Build #418 failed on main.\n\nStep: test\n  FAIL src/lib/format.test.ts > formats file sizes\n  expected "1.5 MB" but got "1.5 MB "\n\nCommit: 3f9c2a1 "tweak size formatting"\nAuthor: Alex Rivera\n\nThis is a demo message.',
  },
  {
    folder: 'INBOX', from: sam, to: [me], subject: 'Design review moved to 3pm', hours: 9, seen: true,
    text: 'Hi Alex, quick heads-up: the design review is now at 15:00 in the small meeting room. Same agenda.\n\nSam',
  },
  {
    folder: 'INBOX', from: hosting, to: [me], subject: 'TLS certificate for mail.golub.example expires in 7 days', hours: 20, seen: false, priority: 1,
    text: 'The certificate for mail.golub.example expires in 7 days.\n\nIf you use automatic renewal you do not need to do anything. Golub reloads renewed certificates without a restart.\n\nThis is a demo message.',
  },
  {
    folder: 'INBOX', from: marko, to: [me], subject: 'Pozdrav iz Beograda', hours: 26, seen: false,
    text: 'Ćao Alex,\n\nStigao sam juče, vreme je odlično. Ako dolaziš sledeće nedelje, javi mi pa idemo na ćevape na Dorćol.\n\nPozdrav,\nMarko',
  },
  {
    folder: 'INBOX', from: weekly, to: [me], subject: 'Why small tools keep winning · Issue #142', hours: 30, seen: true,
    text: 'Why small tools keep winning. A single binary, no database and a config made of environment variables.', html: newsletterHtml,
    unsubscribe: { mailto: 'unsubscribe@weeklybyte.example', url: 'https://weeklybyte.example/unsubscribe', oneClick: true },
  },
  {
    folder: 'INBOX', from: parcel, to: [me], subject: 'Your package is on the way', hours: 34, seen: true,
    text: 'Your package is on the way. Estimated delivery: tomorrow, 9:00-13:00.', html: parcelHtml,
  },
  {
    folder: 'INBOX', from: hosting, to: [me], subject: 'Your receipt for November', hours: 50, seen: true,
    text: 'Thanks for your payment. Your receipt for November is attached. Total: EUR 10.80', html: invoiceHtml,
    attachments: [textFile('2', 'receipt-2026-11.txt', 'text/plain', 'Cloudberry Hosting (fictional)\nReceipt 2026-11\n\nVPS 2 vCPU / 4 GB   9.00 EUR\nBackups             1.80 EUR\n-------------------------\nTotal              10.80 EUR\n')],
  },
  {
    folder: 'INBOX', from: lena, to: [me], subject: 'Can you confirm you got this?', hours: 52, seen: false, receiptTo: lena.address,
    text: 'Hi Alex,\n\nI sent the signed contract by post as well. Could you confirm you got this email?\n\nBest,\nLena',
  },
  {
    folder: 'INBOX', from: jordan, to: [me], subject: 'Lunch on Thursday?', hours: 75, seen: true, answered: true,
    text: 'Thai place around the corner, 12:30?',
  },
  {
    folder: 'INBOX', from: priya, to: [me], subject: 'Onboarding checklist for new hires', hours: 98, seen: true,
    text: 'Hi Alex,\n\nHere is the checklist we discussed:\n\n1. Laptop and accounts on day one\n2. Mail account in Golub, with the shared Team folder\n3. Intro meeting with each team lead in the first week\n4. First small task merged by the end of week two\n\nLet me know if anything is missing.\n\nPriya',
  },
  {
    folder: 'INBOX', from: maya, to: [me], subject: 'Book recommendation', hours: 130, seen: true,
    text: 'You asked for something to read on the train. Try "The Overstory", I could not put it down.',
  },
  {
    folder: 'INBOX', from: sam, to: [me], subject: 'Coffee machine is fixed', hours: 170, seen: true,
    text: 'Good news for everyone on the third floor.',
  },
  {
    folder: 'INBOX', from: golub, to: [me], subject: 'Tips: keyboard shortcuts', hours: 200, seen: true,
    text: 'A few shortcuts to try in the demo:\n\n  Up / Down      previous and next message\n  A              archive\n  S              move to Spam\n  Delete         delete\n  Ctrl+Enter     send while composing\n  Ctrl+S         save a draft\n\nThe full list is in Settings > Keyboard shortcuts.',
  },
  {
    folder: 'Projects', from: priya, to: [me], subject: 'Website relaunch: timeline', hours: 120, seen: true, flagged: true,
    text: 'Proposed timeline:\n\n- Week 1: content inventory\n- Week 2-3: design\n- Week 4: build\n- Week 5: launch\n\nPriya',
  },
  {
    folder: 'Projects', from: sam, to: [me], subject: 'Budget approved', hours: 150, seen: true,
    text: 'Finance approved the budget for the relaunch. We are good to go.',
  },
  {
    folder: 'Projects/Website', from: lena, to: [me], subject: 'Homepage copy, second pass', hours: 80, seen: false,
    text: 'I shortened the hero text and moved the FAQ lower on the page. Let me know what you think.\n\nLena',
  },
  {
    folder: 'Projects/Website', from: maya, to: [me], subject: 'Screenshots for the feature section', hours: 110, seen: true,
    text: 'Attached is the first screenshot, more coming tomorrow.', attachments: [photo('screenshot-1.png')],
  },
  {
    folder: 'Archive', from: jordan, to: [me], subject: 'Apartment keys', hours: 400, seen: true,
    text: 'Left the spare keys with your neighbour on the second floor.',
  },
  {
    folder: 'Archive', from: hosting, to: [me], subject: 'Your receipt for October', hours: 760, seen: true,
    text: 'Thanks for your payment. Total: EUR 10.80',
  },
  {
    folder: 'Archive', from: marko, to: [me], subject: 'Slike sa puta', hours: 900, seen: true,
    text: 'Evo nekoliko slika sa puta, ostale šaljem preko linka.', attachments: [photo('put.png')],
  },
  {
    folder: 'Sent', from: me, to: [priya], subject: 'Re: Onboarding checklist for new hires', hours: 96, seen: true,
    text: 'Looks complete to me. Maybe add "shadow a support shift" in week two?\n\nAlex',
  },
  {
    folder: 'Sent', from: me, to: [jordan], subject: 'Re: Lunch on Thursday?', hours: 74, seen: true,
    text: 'Perfect, see you there.',
  },
  {
    folder: 'Drafts', from: me, to: [lena], subject: 'Contract questions', hours: 4, seen: true,
    text: 'Hi Lena,\n\nThanks for sending the contract. Two quick questions before I sign:\n\n1. ',
  },
  {
    folder: 'Junk', from: spammer, to: [me], subject: 'Congratulations!!! You have been selected', hours: 12, seen: false,
    text: 'You have won a prize. Click the link to claim it within 24 hours.\n\n(This is a fake spam message for the Golub demo.)',
  },
  {
    folder: 'Junk', from: { name: 'Account Security', address: 'security@verify-now.example' }, to: [me], subject: 'Urgent: verify your mailbox', hours: 40, seen: true,
    text: 'Your mailbox will be closed unless you verify it today.\n\n(This is a fake phishing message for the Golub demo.)',
  },
  {
    folder: 'Trash', from: weekly, to: [me], subject: 'Last chance: annual plan discount', hours: 300, seen: true,
    text: 'Our annual plan is 30% off until Sunday.',
  },
];

const folders: DemoFolder[] = [
  { name: 'INBOX', special: 'inbox', subscribed: true, uidNext: 1 },
  { name: 'Drafts', special: 'drafts', subscribed: true, uidNext: 1 },
  { name: 'Sent', special: 'sent', subscribed: true, uidNext: 1 },
  { name: 'Archive', special: 'archive', subscribed: true, uidNext: 1 },
  { name: 'Junk', special: 'junk', subscribed: true, uidNext: 1 },
  { name: 'Trash', special: 'trash', subscribed: true, uidNext: 1 },
  { name: 'Projects', subscribed: true, uidNext: 1 },
  { name: 'Projects/Website', subscribed: true, uidNext: 1 },
];

export function seed(now = Date.now()): DemoState {
  const fs = folders.map((f) => ({ ...f }));
  const ids = new Map<string, string>();
  const messages: DemoMessage[] = [];
  // older messages get lower uids, like on a real server
  const ordered = [...specs].sort((a, b) => b.hours - a.hours);
  for (const [i, s] of ordered.entries()) {
    const folder = fs.find((f) => f.name === s.folder)!;
    const messageId = `<${s.id ?? `m${i}`}.${i}@demo.golub.example>`;
    if (s.id) ids.set(s.id, messageId);
    const parent = s.reply ? ids.get(s.reply) : undefined;
    const parentMsg = parent ? messages.find((m) => m.messageId === parent) : undefined;
    messages.push({
      uid: folder.uidNext++,
      folder: s.folder,
      messageId,
      inReplyTo: parent,
      references: parent ? [...(parentMsg?.references ?? []), parent] : undefined,
      subject: s.subject,
      from: [s.from],
      to: s.to ?? [me],
      cc: s.cc ?? [],
      replyTo: [],
      date: new Date(now - s.hours * 3600_000).toISOString(),
      seen: s.seen ?? true,
      flagged: s.flagged ?? false,
      answered: s.answered ?? false,
      priority: s.priority ?? 3,
      text: s.text,
      html: s.html,
      unsubscribe: s.unsubscribe,
      receiptTo: s.receiptTo,
      attachments: s.attachments ?? [],
    });
  }
  return {
    version: STATE_VERSION,
    session: null,
    folders: fs,
    messages,
    settings: {
      ...DEFAULTS,
      identities: [
        { id: 'main', name: DEMO_NAME, email: DEMO_EMAIL, signature: 'Alex Rivera\nProduct designer', default: true },
        { id: 'work', name: 'Alex Rivera', email: 'alex.rivera@brightfield.example', organization: 'Brightfield Studio', signature: 'Alex Rivera · Brightfield Studio' },
      ],
      responses: [
        { id: 'thanks', name: 'Thanks, will check', text: 'Thanks! I will take a look and get back to you by the end of the day.' },
        { id: 'ooo', name: 'Out of office', text: 'I am away until Monday with limited access to email.' },
      ],
    },
    contacts: {
      contacts: [
        { id: 'c1', name: maya.name!, emails: [maya.address], phones: ['+1 555 0101'], groups: ['Friends', 'Hiking'] },
        { id: 'c2', name: jordan.name!, emails: [jordan.address], groups: ['Friends', 'Hiking'] },
        { id: 'c3', name: priya.name!, emails: [priya.address], org: 'Brightfield Studio', groups: ['Team'] },
        { id: 'c4', name: sam.name!, emails: [sam.address], org: 'Brightfield Studio', groups: ['Team'] },
        { id: 'c5', name: marko.name!, emails: [marko.address], phones: ['+381 60 000 0000'], notes: 'Belgrade', groups: ['Friends'] },
        { id: 'c6', name: lena.name!, emails: [lena.address], org: 'Fischer Legal', notes: 'Contract for the studio space' },
      ],
      groups: ['Friends', 'Hiking', 'Team'],
      collected: [
        { name: 'Cloudberry Hosting', email: 'support@cloudberry.example', count: 2, last: new Date(now - 900 * 3600_000).toISOString() },
      ],
    },
    keys: [],
  };
}

# Settings

Open settings with the cog next to your address at the top of the folder column. **Back to mail** (or Esc) returns to your mailbox; the arrow keys move between sections.

Changes are saved as soon as you make them. Settings are stored in a hidden folder of your own mailbox, so they follow you to every browser and device, and survive a move to another server.

| Group | Sections |
|---|---|
| Preferences | [General](#general), [Mailbox view](#mailbox-view), [Displaying messages](#displaying-messages), [Composing messages](#composing-messages), [Special folders](#special-folders) |
| Account | [Folders](#folders), [Identities](#identities), [Responses](#responses), [Encryption (PGP)](#encryption-pgp) |
| Golub | [About](#about), [Keyboard shortcuts](#keyboard-shortcuts) |

## General

![General](images/settings-general.png)

| Option | Choices | Default | What it does |
|---|---|---|---|
| Language | English, Srpski, العربية | your browser's language | Language of the whole interface. Arabic also switches the layout to right to left. |
| Theme | Same as device, Light, Dark | Same as device | Colours of the interface. Also on the switch at the bottom of the folder column. |
| Show today's mail with time only | on / off | on | Today's messages show only the time; older ones show the date. |
| Check for new mail every | Never, 30 s, 60 s, 5 min, 10 min | 60 seconds | A fallback check. When the mail server supports it, new mail shows up immediately anyway. |

## Mailbox view

![Mailbox view](images/settings-mailbox.png)

| Option | Choices | Default | What it does |
|---|---|---|---|
| Messages per page | 25, 50, 100, 200 | 50 | How many messages one page of the list shows. |
| Mark previewed messages as read | Immediately, After a delay, Never | Immediately | When an opened message counts as read. **After a delay** adds a **Delay** choice: 1, 3, 5, 10 or 30 seconds (default 3). |
| When deleting | Move to Trash, Delete permanently | Move to Trash | Deleting in Trash itself always deletes permanently. |
| Empty Trash when signing out | on / off | off | Permanently deletes everything in Trash when you click **Sign out**. |

The sort order and conversations are set from **Options** above the message list; see [Using Golub](Using-Golub#sorting-and-conversations).

## Displaying messages

![Displaying messages](images/settings-display.png)

| Option | Choices | Default | What it does |
|---|---|---|---|
| Prefer plain text | on / off | off | Shows the plain-text version of messages that have one. You can still switch per message. |
| Show HTML messages dark in the dark theme | on / off | on | Darkens HTML messages so they match the dark theme. Pictures keep their colours. |
| Remote images | Ask every time, Always show | Ask every time | Whether images from other websites load. They always load through Golub, so senders never see your IP address. Tracking pixels are removed either way. |
| Show email addresses next to names | on / off | on | Shows `Name <address>` in the message header instead of only the name. |

## Composing messages

![Composing messages](images/settings-compose.png)

| Option | Choices | Default | What it does |
|---|---|---|---|
| Compose in HTML | on / off | on | New messages start as rich text; off starts them as plain text. |
| When replying | Start new message above the quote, below the quote | above | Where your text goes in a reply. |
| Forward messages | Inline, As attachment | Inline | **As attachment** forwards the original message as an `.eml` file. |
| Add signature to replies and forwards | on / off | on | New messages always get the signature of the chosen identity. |
| Check spelling while writing | on / off | on | Uses your browser's dictionary for the language set in the browser. |
| Remember the people I write to | on / off | on | Adds new recipients to **Collected addresses** in Contacts, for suggestions. |
| Save drafts automatically every | Never, 30 s, 60 s, 3 min, 5 min | 60 seconds | Encrypted messages are never saved as drafts. |

## Special folders

![Special folders](images/settings-special.png)

Golub finds Drafts, Sent, Spam, Trash and Archive on its own, from the folder flags your mail server sets. Pick a folder here only if your server uses different names; **Automatic** goes back to detection.

## Folders

![Folders](images/settings-folders.png)

Every folder with its number of messages and size. The bar shows each folder's share of your quota, or of all your mail when the server sets no quota; with a quota, the total also shows the limit.

- **Create**: type a name at the top. Use your server's separator (usually `.` or `/`) for subfolders, like `Work/Projects`.
- **Show in list**: hides or shows the folder in the folder column (IMAP subscription). Inbox is always shown.
- **Rename**, **Delete** (with all its messages), **Empty** (deletes all messages, keeps the folder).
- **Import** adds messages from `.eml` or `.mbox` files, up to 200 MB per import.
- **Export** downloads the whole folder as one `.mbox` file, which Thunderbird and most mail programs can open.

## Identities

![Identities](images/settings-identities.png)

An identity is a name and address you send from. Each has:

| Field | What it does |
|---|---|
| Display name | Shown to recipients next to your address. |
| Email | Sender address. Your mail server may refuse addresses other than your own or its aliases; compose warns about this. |
| Organization | Added as an `Organization` header. |
| Reply-To | Where replies should go, if not to the sender address. |
| Bcc | Always sends a hidden copy to this address. |
| Signature | Added to new messages, and to replies and forwards if that option is on. Tick **Signature is HTML** to write it as HTML. |
| Default identity | Used for new messages. Replies use the identity the original was sent to. |

Choose the identity per message with **From** in compose.

## Responses

![Responses](images/settings-responses.png)

Saved replies you use often. Each has a name and text; insert them in compose from the **Responses** menu.

## Encryption (PGP)

![Encryption](images/settings-pgp.png)

Create or import your own key, import other people's public keys, export or delete keys, and lock unlocked keys. Everything about PGP is on its own page: [Encryption (PGP)](PGP).

## About

![About](images/settings-about.png)

The Golub version, license, link to the source code, and the open source projects Golub is built with.

## Keyboard shortcuts

![Keyboard shortcuts](images/settings-shortcuts.png)

The full list is also on [Keyboard shortcuts](Keyboard-shortcuts).

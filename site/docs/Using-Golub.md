# Using Golub

## Signing in

Open Golub and sign in with your full email address and mailbox password. The language and theme can be changed on the login page before signing in. If your hosting panel has a "Webmail" button, it may sign you in directly ([single sign-on](Single-sign-on)).

![Login page](images/login.png)

You stay signed in until you click **Sign out** at the bottom of the folder column, or until the session ends (12 hours by default).

## The mailbox

![Mailbox](images/mailbox.png)

The screen has three columns:

1. **Folders** on the left, with your address, the settings cog, **Compose** and **Contacts** at the top, and **Sign out** and the theme switch (device, light, dark) at the bottom. Unread counts are shown next to each folder.
2. **The message list** in the middle, with the **Select** and **Options** menus, **Refresh**, the search box and paging.
3. **The open message** on the right.

Drag the borders between the columns to resize them; double-click a border to reset it. The sizes are remembered in your browser.

Inbox, Drafts, Sent, Spam, Trash and Archive are recognised automatically and shown in your language. If your server uses other names, pick them in [Settings → Special folders](Settings#special-folders).

## Folders

- Click a folder to open it. New mail shows up on its own while Golub is open.
- **Drag messages onto a folder** to move them there.
- Create, rename, delete, empty, hide, import and export folders in [Settings → Folders](Settings#folders).

## The message list

Each row shows the sender, subject, date, and icons for attachments, flags and high priority. A blue dot marks unread mail; click the dot to switch between read and unread. Hovering a row shows the message size and quick buttons to flag or delete it.

### Selecting messages

![Several messages selected](images/list-select.png)

- **Ctrl+click** (**⌘+click** on a Mac) adds or removes a message from the selection, **Shift+click** selects a range, **Ctrl+A** selects the whole page.
- The **Select** menu selects all, unread, flagged, inverts or clears the selection, and can mark the whole folder as read.
- With several messages selected, the bar above the list marks them read or unread, flags, archives, deletes or moves them.
- On a phone, swipe a row right to archive it and left to delete it.

After a move, archive or delete, the notice at the bottom has an **Undo** button.

### Sorting and conversations

![Options menu](images/list-options.png)

**Options** sorts the folder by date, arrival, subject, sender or size, in either order, and turns on **Group messages into conversations**. Click **Save** to apply. Sorting happens on the mail server, so it is just as fast in a folder of 50,000 messages.

With conversations on, replies are grouped under the first message; the number shows how many messages the conversation has, and the arrow expands it.

![Conversations](images/threads.png)

### Search

![Search](images/search.png)

Type in the search box and press Enter. Golub searches subject, sender and recipients in the current folder. The filter button next to the box adds:

- **Also search message text**
- **Search all folders**: results then show which folder each message is in
- **Unread only**, **Flagged only**, **With attachments**
- **From** and **To** dates

The number on the filter button shows how many filters are active; **Clear** removes them. Press Esc in the search box to go back to the whole folder.

## Reading mail

![Reading a message](images/message.png)

The toolbar above a message has **Reply**, **Reply all**, **Forward**, **Delete**, **Archive**, **Mark as read or unread** and **Flag**. The icons at the top right switch between plain text and HTML, between the dark and light view, and show all headers.

**More** opens the rest:

![More menu](images/message-more.png)

- **Print**, **Download (.eml)**, **Show source**
- **Edit as new**: opens a copy of the message in compose
- **Open in new window**
- **Move to…** and **Copy to…**

### Remote images and trackers

To protect your privacy, images from other websites are hidden until you ask for them, and known tracking pixels are always removed. Click **Show images** to load the images of one message; they are fetched through Golub, so the sender doesn't see your IP address. To always show them, change [Settings → Displaying messages](Settings#displaying-messages).

![Remote images hidden](images/message-images.png)

### Attachments

Attachments are listed under the message header. Images, PDFs and text files open in a preview; everything can be downloaded.

### Also in the message view

- **Unsubscribe** appears for mailing lists that offer it.
- When the sender asked for a read receipt, Golub asks whether to send it. Nothing is sent automatically.
- High and low priority are shown next to the subject.
- HTML messages are shown darker in the dark theme. Turn this off with the moon icon above the message, or for all messages in [Settings](Settings#displaying-messages).

## Writing mail

![Compose](images/compose.png)

Click **Compose**. Fill in the recipients: Golub suggests people from your contacts and people you wrote to before, and turns every finished address into a chip. **Cc** and **Bcc** are on the right.

- **From** chooses one of your [identities](Settings#identities); its signature is added automatically.
- The toolbar has bold, italic, underline, lists, quotes, links and clear formatting. **Plain text** switches to plain text, **Rich text** back.
- **Responses** inserts one of your saved replies ([Settings → Responses](Settings#responses)).
- **Priority** and **Request read receipt** are next to it.
- **Attach** adds files. A message can be up to 25 MB in total.
- Your browser checks spelling as you type.
- Drafts are saved automatically every minute, or with **Save draft**. Closing compose with unsaved changes asks whether to keep them.
- **Encrypt** and **Sign** appear once you have a PGP key: see [Encryption (PGP)](PGP).

Press **Ctrl+Enter** to send. A message without a subject asks for confirmation first.

## Contacts

![Contacts](images/contacts.png)

**Contacts** keeps names, email addresses, phone numbers, organization and notes, sorted into groups.

- **New contact** and **New group** are at the top; click a contact to edit it.
- **Write email** writes to one contact; **Write to everyone in …** writes to a whole group.
- **Collected addresses** are people you wrote to who are not in your contacts yet. They are suggested in compose; add them to your contacts or forget them. Collecting can be turned off in [Settings → Composing messages](Settings#composing-messages).
- **Import vCard** and **Export vCard** move contacts to and from other programs.

Contacts are stored in your own mailbox, so they move with it to a new server.

## On a phone

Golub works on phones and tablets. The folder list opens from the menu button at the top left; the message list and the open message each take the full screen.

| Message list | Menu | Message |
|---|---|---|
| ![Mobile list](images/mobile-list.png) | ![Mobile menu](images/mobile-menu.png) | ![Mobile message](images/mobile-message.png) |

## Dark theme

The theme switch at the bottom of the folder column follows your device, or forces light or dark.

![Dark theme](images/dark.png)

See also: [Keyboard shortcuts](Keyboard-shortcuts), [Settings](Settings).

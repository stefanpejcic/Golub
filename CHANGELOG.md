# Changelog

What changed in each Golub release, for the people who use and run it. The website's changelog and the release notes on GitHub are made from this file.

## 0.5.1 (2027-01-01)

### New
- `GOLUB_BRAND_ICON` sets your own icon for the browser tab.

## 0.5.0 (2027-01-01)

### New
- A new look: a dark frame around the mailbox, search in the top bar and a new login page.
- `GOLUB_BRAND_LOGO_DARK` sets a second logo for the menu and the dark theme. Without it your logo sits on a white plate there, so dark lettering stays readable.

### Fixed
- A quick click right after switching folders could open or delete the wrong message. The list now empties until the new folder is loaded.
- Links follow your accent colour, and an accent too dark or too light for the theme is shown in a shade that can be read.

## 0.4.4 (2026-12-11)

### Fixed
- On phones the menu shows the folder list again, next to the folder picker in the top bar.

## 0.4.3 (2026-12-11)

### New
- Step through a message's attachments in the preview with arrows or the left and right keys.
- The quota bar opens the folder settings.

### Security
- Built with Go 1.27.5 and a newer networking library, which fix known flaws, one of them in the handling of international domain names (GO-2026-7051).

## 0.4.2 (2026-12-07)

### New
- On phones, reply, reply all and forward sit at the bottom of the message, and the top bar is one row of icons.

### Security
- The address of the control panel is escaped in the page when Golub runs inside one.

## 0.4.1 (2026-12-03)

### Fixed
- Updating from WHM works on servers where `/tmp` does not allow programs to run.
- The WHM page shows the right version label and links to the documentation and the website.

## 0.4.0 (2026-12-03)

### New
- A plugin for cPanel & WHM puts Golub next to Roundcube in webmail, with settings and updates in WHM and monitoring by Service Manager.
- Golub can run inside a control panel's webmail session, and single sign-on tokens can carry the mailbox login.

## 0.3.4 (2026-12-02)

### Fixed
- Settings, contacts, keys and new folders are saved on cPanel and other servers that keep every folder under `INBOX.`.

## 0.3.3 (2026-11-30)

### New
- A fresh look: cyan accent and coloured folder icons.

### Fixed
- Clicking a folder on the contacts page opens it.

## 0.3.2 (2026-11-29)

### New
- Swedish.
- A live demo that runs entirely in the browser, and the golubmail.com website.

## 0.3.1 (2026-11-28)

### Fixed
- The inner parts of PGP messages no longer show up as attachments.
- The dates in advanced search stay inside the panel.

## 0.3.0 (2026-11-28)

### Faster
- Folders, quota and the inbox load once after sign-in.
- Only the language in use is loaded.

## 0.2.0 (2026-11-27)

### New
- PGP in the browser: sign, encrypt and read PGP mail, with your keys kept in a hidden folder of your mailbox.
- Arabic, with a full right-to-left layout.
- A dark view for HTML mail.

## 0.1.0 (2026-11-27)

The first release.

### New
- Read, write, reply and forward mail, with drafts, several messages selected at once, undo and keyboard shortcuts.
- Threads, advanced search and live updates when new mail arrives.
- Contacts with groups, recipient autocomplete, and vCard import and export.
- Preview of images, PDF and text attachments, and import and export of folders.
- Tracking pixels are blocked, and one click unsubscribes from lists.
- Your own name, logo and accent colour, dark theme and a phone layout.

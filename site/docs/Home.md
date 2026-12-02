# Golub documentation

Golub is a fast, privacy-first webmail client: one small Go binary with no database, which works with any IMAP and SMTP server. Settings, contacts, signatures and PGP keys are stored in hidden folders of the user's own mailbox, so they survive a server migration and Golub itself keeps no state.

![Golub mailbox](images/message.png)

## For administrators

- [Installation](Installation): run Golub with Docker, connect it to your mail server, HTTPS and reverse proxies
- [Configuration](Configuration): every environment variable, with defaults and examples
- [Single sign-on](Single-sign-on): log users in from a control panel without a second password
- [cPanel](cPanel): add Golub to cPanel's webmail apps, next to Roundcube
- [OpenPanel](OpenPanel): switch OpenPanel's webmail from Roundcube to Golub
- [Branding](Branding): your own name, logo and accent colour
- [Updating](Updating)
- [Troubleshooting](Troubleshooting)

## For users

- [Using Golub](Using-Golub): the mailbox, folders, message list, search, threads, reading and writing mail, contacts, mobile
- [Settings](Settings): every settings page and what each option does
- [Encryption (PGP)](PGP): keys, encrypted and signed mail
- [Keyboard shortcuts](Keyboard-shortcuts)

## For contributors

- [Languages and translations](Languages)
- Source code, issues and releases: [github.com/stefanpejcic/Golub](https://github.com/stefanpejcic/Golub)
- The screenshots on these pages come from invented demo mail and are made with `e2e/screenshots/docs.mjs`

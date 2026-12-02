# OpenPanel

<!-- description: Golub comes with OpenPanel: switch the webmail client from Roundcube to Golub and set its domain in OpenAdmin, or with opencli. -->

[OpenPanel](https://openpanel.com) ships Golub as one of its webmail clients. There is nothing to install: the administrator switches from Roundcube to Golub in OpenAdmin, and users find their mail at the same webmail address as before.

## Switch to Golub

1. In OpenAdmin, open **Emails > Settings**.
2. Under **Webmail**, choose **Golub** as the **Webmail client**.
3. Click **Save client**.

![The Webmail section of Emails > Settings in OpenAdmin, with Golub as the webmail client](images/openpanel-webmail.png)

OpenAdmin stops Roundcube and starts Golub in its place; only one of the two runs at a time. The first switch downloads the Golub image, so it can take a minute or two. **Current software** and **Status** in the same section show which client is running.

To go back, choose **Roundcube** and save again. Mail, folders and contacts stay on the mail server, so nothing is lost either way. Golub's own settings and contacts live in each mailbox too, and are there again the next time you switch to Golub.

## Webmail domain

**Webmail domain** in the same section sets the address of the webmail, for example `webmail.example.net`. Golub is served on that domain, and `/webmail` on every user's domain redirects to it. Click **Save domain** to apply it.

The domain is the same for Roundcube and Golub, so switching the client doesn't change the address users open.

## From the command line

```
opencli email-webmail client golub       # switch to Golub
opencli email-webmail client roundcube   # switch back to Roundcube
opencli email-webmail domain webmail.example.net
```

## Settings

OpenPanel connects Golub to its mail server and keeps Golub's secrets in its own configuration, so Golub works without further setup. For branding, defaults for new users and the other options, see [Configuration](Configuration).

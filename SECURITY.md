# Security policy

## Supported versions

Security fixes go into the latest release. Golub keeps no state, so updating is pulling the new image and recreating the container; see [Updating](https://golubmail.com/docs/updating/).

| Version | Supported |
|---|---|
| Latest `0.x` release | Yes |
| Older releases | No, please update |

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

**[Report a vulnerability on GitHub](https://github.com/stefanpejcic/Golub/security/advisories/new)**

Include what you can of:

- the Golub version (from `GET /healthz`) and how it is deployed
- the steps to reproduce, or a proof of concept
- what an attacker could do with it
- for a mail that renders unsafely, the `.eml` file with private details removed

You will get an answer on the advisory. Once a fix is released, the advisory is published with credit to the reporter, unless you prefer to stay anonymous.

## Scope

In scope: the Golub server and web interface in this repository, and the published container images.

Out of scope: the mail server Golub connects to, the live demo at demo.golubmail.com (a static page with made-up mail and no server), and the golubmail.com website itself.

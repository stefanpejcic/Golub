# Branding

<!-- description: Put your own name, logo and accent colour on Golub with four environment variables, readable in the light and dark themes. -->

Four variables put your own name, logo and colour on Golub. All are optional.

| Variable | Example | Where it shows |
|---|---|---|
| `GOLUB_BRAND_NAME` | `Example Mail` | Browser tab title, and the login page when there is no logo. Up to 64 characters. |
| `GOLUB_BRAND_LOGO` | `/etc/golub/logo.svg` | In place of the pigeon: on the login page, above the folder menu and in Settings → About. `.png`, `.jpg`, `.svg` or `.webp`, up to 512 KB. |
| `GOLUB_BRAND_LOGO_DARK` | `/etc/golub/logo-dark.svg` | In place of the logo on dark surfaces: the folder menu, and every page in the dark theme. Same formats; needs `GOLUB_BRAND_LOGO` too. |
| `GOLUB_BRAND_ACCENT` | `#0f766e` | Buttons, links, highlights and the drawing of the server. Must be `#rrggbb`. |

The logo files are read once at startup, so mount them into the container read-only:

```yaml
services:
  golub:
    image: ghcr.io/stefanpejcic/golub:stable
    volumes:
      - ./logo.svg:/etc/golub/logo.svg:ro
      - ./logo-dark.svg:/etc/golub/logo-dark.svg:ro
    environment:
      GOLUB_BRAND_NAME: "Example Mail"
      GOLUB_BRAND_LOGO: /etc/golub/logo.svg
      GOLUB_BRAND_LOGO_DARK: /etc/golub/logo-dark.svg
      GOLUB_BRAND_ACCENT: "#0f766e"
```

## Light and dark

The menu and the top bar are dark in both themes, so a logo with dark lettering needs some help there:

- With `GOLUB_BRAND_LOGO_DARK`, Golub shows that file on dark surfaces. Use a version with light lettering.
- Without it, the logo sits on a small white plate on dark surfaces, so it stays readable as it is.
- If one logo reads well on both, set both variables to the same file and there is no plate.

The accent colour is used as you give it wherever it can be seen. When it is too dark for a dark surface or too light for a light one, Golub shows a lighter or darker shade of it there. Button text turns black or white, whichever reads better.

Without these variables, the login page shows the Golub name and pigeon:

![Default login page](images/login.png)

## Tips

- A wide logo with a transparent background works best; SVG stays sharp at every size.
- To change a logo, replace the file and restart the container.

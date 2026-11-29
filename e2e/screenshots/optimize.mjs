// SPDX-License-Identifier: GPL-3.0-or-later
// Makes AVIF and WebP copies of the site's screenshots in a few widths, for <picture> srcsets: node screenshots/optimize.mjs
// Run it again after taking new screenshots; the site build turns every screenshot into a picture that uses them.
import sharp from 'sharp';
import { readdirSync } from 'node:fs';

const site = new URL('../../site/', import.meta.url).pathname;
const dirs = [`${site}screens/`, `${site}docs/images/`];

// phone shots are tall and shown narrow, the tablet one is shown alone, desktop shots fill a column or the page
const widthsFor = (name) =>
  name.startsWith('phone-') || name.startsWith('mobile-') ? [400, 800] : name === 'tablet' ? [512, 1024] : [720, 1080, 1440];

for (const dir of dirs) {
  for (const file of readdirSync(dir).filter((f) => /\.(jpg|png)$/.test(f))) {
    const name = file.replace(/\.(jpg|png)$/, '');
    const { width } = await sharp(dir + file).metadata();
    const widths = widthsFor(name);
    for (const w of widths) {
      const resized = sharp(dir + file).resize({ width: Math.min(w, width) });
      await resized.clone().avif({ quality: 55, effort: 6 }).toFile(`${dir}${name}-${w}.avif`);
      await resized.clone().webp({ quality: 78 }).toFile(`${dir}${name}-${w}.webp`);
    }
    console.log(dir.replace(site, ''), name, widths.join(', '));
  }
}

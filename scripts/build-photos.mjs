// Resizes the site's photographs into responsive AVIF, WebP and JPEG copies.
//
//   Originals:  src/assets/photos/<name>.<jpg|png|avif|webp>  (untinted)
//   Output:     public/photos/<name>-<width>.<avif|webp|jpg>
//   Manifest:   src/data/photos.json  (sizes the <Photo> component reads)
//
// The green tint is NOT baked in: it is a CSS layer (see .photo in
// src/styles/global.css), so to change a photo, replace the original,
// run `npm run photos`, and commit. Widths larger than the original are
// skipped, never upscaled.
import sharp from 'sharp';
import { readdir, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const SRC = 'src/assets/photos';
const OUT = 'public/photos';
const WIDTHS = [480, 800, 1200, 1600, 2400];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const manifest = {};
for (const file of (await readdir(SRC)).sort()) {
  if (!/\.(jpe?g|png|avif|webp)$/i.test(file)) continue;
  const name = path.parse(file).name;
  const img = sharp(path.join(SRC, file)).rotate();
  const { width, height } = await img.metadata();
  const widths = WIDTHS.filter((w) => w < width);
  if (!widths.length || widths.at(-1) < width) widths.push(Math.min(width, 2400));
  for (const w of [...new Set(widths)]) {
    const r = img.clone().resize({ width: w });
    await r.clone().avif({ quality: 52, effort: 6 }).toFile(`${OUT}/${name}-${w}.avif`);
    await r.clone().webp({ quality: 74 }).toFile(`${OUT}/${name}-${w}.webp`);
    await r.clone().jpeg({ quality: 78, mozjpeg: true }).toFile(`${OUT}/${name}-${w}.jpg`);
  }
  manifest[name] = { width, height, widths: [...new Set(widths)] };
  console.log(name, `${width}x${height}`, '->', manifest[name].widths.join(', '));
}
await writeFile('src/data/photos.json', JSON.stringify(manifest, null, 2) + '\n');

// Google Play graphics from assets/logo/logo.svg: 512 px icon and 1024x500 feature graphic.
// Run: node scripts/store.mjs  -> store/icon-512.png, store/feature-graphic.png
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNOW = '#FFFAFA';
const CARBON = '#0C0C0C';
const MUTED = 'rgba(255,250,250,0.55)';

const src = readFileSync(path.join(root, 'assets/logo/logo.svg'), 'utf8');
const [, , vw, vh] = (src.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 256 256').split(/\s+/).map(Number);
const inner = src
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<title>[\s\S]*?<\/title>/g, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .trim()
  .replace(/fill="#[0-9a-fA-F]{3,8}"/g, `fill="${SNOW}"`);

// The mark scaled to `size` px, top-left at (x, y).
const mark = (x, y, size) => {
  const s = size / Math.max(vw, vh);
  return `<g transform="translate(${x + (size - vw * s) / 2} ${y + (size - vh * s) / 2}) scale(${s})">${inner}</g>`;
};

const out = (f) => path.join(root, 'store', f);
const font = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;

const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" fill="${CARBON}"/>${mark(512 * 0.19, 512 * 0.19, 512 * 0.62)}</svg>`;

const feature = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
  <rect width="1024" height="500" fill="${CARBON}"/>
  ${mark(110, 150, 200)}
  <text x="370" y="240" ${font} font-size="96" font-weight="700" fill="${SNOW}" letter-spacing="-2">LogFit</text>
  <text x="372" y="298" ${font} font-size="32" fill="${MUTED}">Weight, calories, steps, workouts.</text>
  <text x="372" y="340" ${font} font-size="32" fill="${MUTED}">Ten seconds a day.</text>
</svg>`;

await Promise.all([
  sharp(Buffer.from(icon)).png().toFile(out('icon-512.png')),
  sharp(Buffer.from(feature)).flatten({ background: CARBON }).png().toFile(out('feature-graphic.png')),
]);

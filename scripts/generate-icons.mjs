// Generates the browser tab, PWA and Safari icons from public/brand/mark.svg,
// the ring mark on its own. Re-run with `node scripts/generate-icons.mjs` if
// the mark ever changes.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const BRAND = "#F36705";

const mark = await readFile(path.join(publicDir, "brand", "mark.svg"), "utf8");
const inner = mark.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
if (inner === mark) throw new Error("mark.svg root <svg> changed — update the regex");

/** The 100x136 mark centred on a 200x200 tile, `height` units tall. */
function tile(background, color, height) {
  const s = height / 136;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${background}<g transform="translate(100 100) scale(${s}) translate(-60 -68)">${inner.replaceAll(BRAND, color)}</g></svg>`;
}

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: (72 * size) / 200 }).resize(size, size).png().toBuffer();

const white = '<rect width="200" height="200" fill="#ffffff"/>';
const onWhite = (height) => tile(white, BRAND, height);
// Browser tabs: white mark on an orange circle, transparent corners.
const tab = tile(`<circle cx="100" cy="100" r="100" fill="${BRAND}"/>`, "#ffffff", 164);

async function write(file, data) {
  await writeFile(path.join(root, file), data);
  console.log(`  ${file}`);
}

console.log("Generating icons:");
await write("public/tab-icon-192.png", await png(tab, 192));
// App icons. icon-192.png is also the logo in the emails (see emails/).
await write("public/icon-192.png", await png(onWhite(168), 192));
await write("public/icon-512.png", await png(onWhite(168), 512));
// Maskable: Android crops to a circle, so keep the mark inside the safe zone.
await write("public/icon-maskable-512.png", await png(onWhite(124), 512));
// iOS home screen: no transparency, no rounding (the OS applies its own mask).
await write("public/apple-touch-icon.png", await png(onWhite(160), 180));
// Monochrome Safari pinned-tab icon.
await write("public/mask-icon.svg", mark);

// favicon.ico: a directory of PNG images, one per size.
const sizes = [16, 32, 48, 256];
const images = await Promise.all(sizes.map((size) => png(tab, size)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach((image, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(sizes[i] % 256, at);
  header.writeUInt8(sizes[i] % 256, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(image.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
await write("app/favicon.ico", Buffer.concat([header, ...images]));

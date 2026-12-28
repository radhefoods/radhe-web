// Makes the icon of the shop from the owner's peacock feather and writes
// every file a browser, a phone or a search engine asks for:
//
//   src/app/favicon.ico            16, 32 and 48 px
//   src/app/icon.png               192 px (a multiple of 48, as Google asks)
//   src/app/apple-icon.png         180 px on the shop's ground (iOS)
//   public/brand/icon-192.png      the web manifest, on the shop's ground
//   public/brand/icon-512.png
//   public/brand/icon-maskable-512.png   with room for Android's masks
//
// Run `node scripts/make-icons.mjs` after the feather changes; the files
// are committed. `sharp` is the one Next.js brings along.
//
// The feather is the owner's picture (2026-12-28: `feather-64.webp`, with
// the same picture in 128, 256 and 442 px beside it in `public/brand`).
// Every icon is made from the largest of them, so that none is a small
// file drawn larger. The empty margin of the picture is cut away first:
// the feather is taller than wide, and it then stands as tall as the
// square it is given (owner: "slightly larger within the favicon area"),
// whole, in its own proportions and in its own colours. The icons of a
// tab have no ground of their own: the gold rim of the feather carries it
// on a light and on a dark tab alike.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

/** The largest of the owner's files: the one every icon is made from. */
const SOURCE = "public/brand/feather-442.webp";

/** The ground of the shop (`--color-canvas`), for the icons that need one. */
const GROUND = "#f1f6f1";

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/**
 * The feather without the empty margin around it, as a PNG. A pixel
 * counts as part of the feather from an opacity of 5 % on, so the faint
 * fringe of the picture's edge does not hold the feather small.
 */
async function trimmedFeather() {
  const { data, info } = await sharp(SOURCE)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = info.width;
  let top = info.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] < 13) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) throw new Error(`${SOURCE} is empty`);
  return sharp(SOURCE)
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .png()
    .toBuffer();
}

/**
 * The feather on a transparent square of `size`, whole and centred, as
 * tall as `share` of the square.
 */
async function square(feather, size, share = 1) {
  const inner = Math.round(size * share);
  const before = Math.floor((size - inner) / 2);
  const after = size - inner - before;
  return sharp(feather)
    .resize({
      width: inner,
      height: inner,
      fit: "contain",
      background: CLEAR,
      kernel: "lanczos3",
    })
    .extend({
      top: before,
      bottom: after,
      left: before,
      right: after,
      background: CLEAR,
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** The same on the shop's ground, for the places that paint no ground. */
async function onGround(feather, size, share) {
  return sharp(await square(feather, size, share))
    .flatten({ background: GROUND })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** An `.ico` file holding PNG pictures (every browser of today reads it). */
function ico(pictures) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  const entries = [];
  let offset = 6 + 16 * pictures.length;
  for (const { size, data } of pictures) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...pictures.map((p) => p.data)]);
}

const feather = await trimmedFeather();

const files = {
  "src/app/icon.png": await square(feather, 192),
  "src/app/favicon.ico": ico([
    { size: 16, data: await square(feather, 16) },
    { size: 32, data: await square(feather, 32) },
    { size: 48, data: await square(feather, 48) },
  ]),
  // A home screen rounds the corners of its tiles: a little air around.
  "src/app/apple-icon.png": await onGround(feather, 180, 0.84),
  "public/brand/icon-192.png": await onGround(feather, 192, 0.84),
  "public/brand/icon-512.png": await onGround(feather, 512, 0.84),
  // Android may cut a circle or a rounded square out of the middle 80 %.
  "public/brand/icon-maskable-512.png": await onGround(feather, 512, 0.66),
};
for (const [file, data] of Object.entries(files)) {
  await writeFile(file, data);
  console.log(`${file}  ${data.length} bytes`);
}

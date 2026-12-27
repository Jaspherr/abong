/**
 * Makes the smaller copies of the sample photos in public/photos, so phones and thumbnails
 * don't download the full size. Run it after adding or replacing a photo:
 *
 *   npm run photos -w @abong/web
 */
import { mkdir, readdir } from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const SOURCE = path.join(import.meta.dirname, "../public/photos")
/** Keep in step with PHOTO_WIDTHS in src/lib/photo-sizes.ts. */
const WIDTHS = [320, 640]

const files = (await readdir(SOURCE)).filter((file) => file.endsWith(".webp"))
for (const width of WIDTHS) {
  const target = path.join(SOURCE, String(width))
  await mkdir(target, { recursive: true })
  await Promise.all(files.map((file) => sharp(path.join(SOURCE, file)).resize({ width }).webp({ quality: 72 }).toFile(path.join(target, file))))
}
console.log(`Made ${WIDTHS.join(" and ")}px copies of ${files.length} photos.`)

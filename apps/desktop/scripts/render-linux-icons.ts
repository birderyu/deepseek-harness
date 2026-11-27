/**
 * Rasterize the product icon into the size-named PNGs a Debian package installs
 * under `/usr/share/icons/hicolor`.
 *
 * electron-builder derives each hicolor directory from the icon filename, so a
 * single `icon.png` would land in a made-up `<width>x<height>` directory that no
 * desktop theme looks up. The generated directory is build output, not a
 * committed asset: `pnpm run package:linux:x64` writes it before packaging.
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'

/** Hicolor edges desktop environments request, smallest first. */
export const LINUX_ICON_SIZES = [16, 24, 32, 48, 64, 128, 256, 512] as const

/** Product artwork the Linux icon set is rendered from. */
export const LINUX_ICON_SOURCE = new URL('../resources/icon.png', import.meta.url)

/**
 * Render every hicolor size into a directory named the way electron-builder reads it.
 * @param destination - Directory receiving `<size>x<size>.png` files; replaced when present.
 * @returns Absolute paths of the written PNG files, in size order.
 */
export async function renderLinuxIcons(destination: string): Promise<readonly string[]> {
  const source = await readFile(LINUX_ICON_SOURCE)
  await rm(destination, { recursive: true, force: true })
  await mkdir(destination, { recursive: true })
  const written: string[] = []
  for (const size of LINUX_ICON_SIZES) {
    const file = join(destination, `${String(size)}x${String(size)}.png`)
    await writeFile(file, await sharp(source).resize(size, size, { fit: 'contain' }).png().toBuffer())
    written.push(file)
  }
  return written
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { out: { type: 'string' } } })
  if (values.out === undefined || values.out === '') throw new Error('linux icons: --out must name the icon directory')
  const written = await renderLinuxIcons(values.out)
  console.info(`linux icons: wrote ${written.join(', ')}`)
}

if (process.argv[1] !== undefined && import.meta.filename === resolve(process.argv[1])) await main()

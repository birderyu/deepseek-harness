/** Local Linux .deb configuration: an unsigned package with dsh outside the archive. */

import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import { createElectronBuilderConfig } from '../scripts/electron-builder-config.mjs'
import { desktopTargetBuildPaths } from '../scripts/desktop-build-paths.mjs'
import { localLinuxPackageEnvironment } from '../scripts/desktop-package-environment.mjs'
import { LINUX_ICON_SIZES, renderLinuxIcons } from '../scripts/render-linux-icons.ts'

function linuxConfiguration(): ReturnType<typeof createElectronBuilderConfig> {
  return createElectronBuilderConfig({
    ...localLinuxPackageEnvironment({}),
    DSH_DESKTOP_TARGET_PLATFORM: 'linux',
    DSH_DESKTOP_TARGET_ARCH: 'x64',
  }, 'darwin', 'arm64')
}

describe('Linux desktop package', () => {
  it('builds an unsigned Debian package with a desktop entry and the dsh URL scheme', () => {
    const config = linuxConfiguration()
    expect(config.linux).toMatchObject({
      executableName: 'deepseek-harness',
      category: 'Development',
      syncDesktopName: true,
      target: ['deb'],
      desktop: { entry: { Name: 'DeepSeek Harness', MimeType: 'x-scheme-handler/dsh;', StartupWMClass: 'deepseek-harness' } },
    })
    expect(config.linux.icon).toBe(join(desktopTargetBuildPaths('linux-x64').root, 'linux-icons'))
    expect(config.deb.packageName).toBe('deepseek-harness')
    expect(config.deb.depends).toEqual([
      'libasound2', 'libatk-bridge2.0-0', 'libatk1.0-0', 'libatspi2.0-0', 'libcairo2',
      'libcups2', 'libdbus-1-3', 'libexpat1', 'libgbm1', 'libglib2.0-0', 'libgtk-3-0',
      'libnotify4', 'libnspr4', 'libnss3', 'libpango-1.0-0', 'libsecret-1-0', 'libstdc++6',
      'libudev1', 'libuuid1', 'libx11-6', 'libxcb1', 'libxcomposite1', 'libxdamage1',
      'libxext6', 'libxfixes3', 'libxkbcommon0', 'libxrandr2', 'libxss1', 'libxtst6', 'xdg-utils',
    ])
    // libgcc's package name differs between Debian releases, so libstdc++6 owns that dependency.
    expect(config.deb.depends.some(name => name.startsWith('libgcc'))).toBe(false)
    // A local build owns no update feed and no mandatory-update policy.
    expect(config.publish).toBeNull()
    expect(config.extraMetadata).not.toHaveProperty('dshMandatoryUpdatePolicy')
    expect(config.artifactName).toBe('deepseek-harness-${version}-${os}-${arch}-unsigned.${ext}')
  })

  it('ships the dsh tree beside the archive because the bundled Node cannot read ASAR', () => {
    const config = linuxConfiguration()
    const archiveTargets = config.files.flatMap(entry => typeof entry === 'string' ? [] : [entry.to])
    expect(archiveTargets).not.toContain('dsh')
    expect(archiveTargets).not.toContain('dsh/node_modules')
    const dshResources = config.extraResources
      .filter(entry => 'to' in entry && (entry.to === 'dsh' || entry.to === 'dsh/node_modules'))
    expect(dshResources.map(entry => entry.to)).toEqual(['dsh', 'dsh/node_modules'])
    for (const entry of dshResources) expect(entry).toMatchObject({ filter: ['**/*'] })
  })

  it('renders the standard hicolor sizes electron-builder installs', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'dsh-linux-icons-'))
    onTestFinished(() => rm(directory, { recursive: true, force: true }))
    const written = await renderLinuxIcons(directory)
    expect(written).toHaveLength(LINUX_ICON_SIZES.length)
    for (const size of LINUX_ICON_SIZES) {
      const png = await readFile(join(directory, `${String(size)}x${String(size)}.png`))
      expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')
      expect(png.readUInt32BE(16)).toBe(size)
      expect(png.readUInt32BE(20)).toBe(size)
    }
  })

  it('keeps the macOS archive layout unchanged', () => {
    const config = createElectronBuilderConfig({
      DSH_DESKTOP_APP_ID: 'com.deepseek.harness',
      DSH_DESKTOP_UNSIGNED: '1',
      DSH_DESKTOP_TARGET_PLATFORM: 'darwin',
      DSH_DESKTOP_TARGET_ARCH: 'arm64',
    }, 'darwin', 'arm64')
    expect(config.files).toContainEqual(expect.objectContaining({ to: 'dsh' }))
    expect(config.files).toContainEqual(expect.objectContaining({ to: 'dsh/node_modules' }))
    expect(config.extraResources.some((entry: { to: string }) => entry.to === 'dsh')).toBe(false)
  })
})

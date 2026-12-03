#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { collectCuratedTools, collectTool, discoverRepos, sortTools } from './lib/collect.mjs'
import { GitHub } from './lib/github.mjs'
import { renderProfileReadme } from './lib/profile.mjs'
import { renderNotFound, renderPage } from './lib/render.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

function checkConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('site/config.json must be a JSON object')
  }
  if (!config.site?.title) {
    throw new Error('site/config.json is missing site.title')
  }
  if (!Array.isArray(config.sources) || config.sources.length === 0) {
    throw new Error('site/config.json must define at least one entry in sources')
  }
}

async function copyAssets(outDir) {
  const srcAssets = path.join(here, 'assets')
  const destAssets = path.join(outDir, 'assets')
  await mkdir(destAssets, { recursive: true })
  const entries = await readdir(srcAssets, { withFileTypes: true })
  const assetHashes = {}
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const src = path.join(srcAssets, entry.name)
    const dest = path.join(destAssets, entry.name)
    await copyFile(src, dest)
    const buf = await readFile(src)
    assetHashes[`assets/${entry.name}`] = sha256(buf)
  }
  return assetHashes
}

async function resolveMedia(gh, tool, outDir, warn) {
  const media = tool.media
  if (!media) return null

  const mediaDir = path.join(outDir, 'media')
  if (media.localPath) {
    const abs = path.resolve(here, media.localPath)
    if (!abs.startsWith(here + path.sep)) {
      warn(`Refusing local media outside site/: ${media.localPath}`)
      return null
    }
    try {
      const buf = await readFile(abs)
      await mkdir(mediaDir, { recursive: true })
      const fileName = `${tool.slug}-${path.basename(abs)}`
      await writeFile(path.join(mediaDir, fileName), buf)
      return { ...media, sitePath: `media/${fileName}`, hash: sha256(buf) }
    } catch {
      warn(`Local media not found for ${tool.id}: ${media.localPath}`)
      return null
    }
  }

  if (media.repoPath && tool.owner && tool.repo) {
    const buf = await gh.getFileBuffer(tool.owner, tool.repo, tool.defaultBranch, media.repoPath)
    if (buf) {
      await mkdir(mediaDir, { recursive: true })
      const fileName = `${tool.slug}-${path.basename(media.repoPath)}`
      await writeFile(path.join(mediaDir, fileName), buf)
      return { ...media, sitePath: `media/${fileName}`, hash: sha256(buf) }
    }
  }

  if (media.url) {
    return media
  }
  return null
}

/**
 * Build the West Side Labs hub site and synced profile README.
 * @param {object} [options]
 */
export async function build({
  out = path.resolve(root, process.env.SITE_OUT || '_site'),
  config,
  github,
  only = (process.env.SITE_REPOS || '').split(',').map((s) => s.trim()).filter(Boolean),
  siteUrl = process.env.SITE_URL || '',
  selfRepo = process.env.GITHUB_REPOSITORY || '',
  profileOnly = false,
  syncProfilePath = process.env.PROFILE_OUT || '',
  log = console.log,
} = {}) {
  config ??= JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'))
  checkConfig(config)

  const target = path.resolve(out)
  if (
    target === root ||
    root.startsWith(target + path.sep) ||
    target === here ||
    target.startsWith(here + path.sep)
  ) {
    throw new Error(
      `Refusing unsafe output directory ${target}: must not overwrite repository root or site/.`,
    )
  }

  const gh =
    github ||
    new GitHub({
      token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
      apiUrl: process.env.GITHUB_API_URL || undefined,
      log,
    })

  const warnings = []
  const warn = (msg) => {
    const clean = String(msg).replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 500)
    warnings.push(clean)
    log(`warning: ${clean}`)
  }

  const overrides = config.tools || {}
  const repos = await discoverRepos(gh, config, { selfRepo, only })
  const collectedGithub = []
  for (const repo of repos) {
    const override = overrides[repo.full_name] || overrides[repo.name] || {}
    collectedGithub.push(await collectTool(gh, repo, override, { warn }))
  }

  const collectedCurated = collectCuratedTools(config, { only })
  const merged = sortTools([...collectedCurated, ...collectedGithub], config.order || [])

  const siteMeta = {
    ...config.site,
    url: siteUrl || config.site.url || '',
  }

  if (!profileOnly) {
    await rm(target, { recursive: true, force: true })
    await mkdir(target, { recursive: true })
  } else {
    await mkdir(target, { recursive: true })
  }

  const toolsWithMedia = []
  for (const tool of merged) {
    const resolvedMedia = profileOnly ? tool.media : await resolveMedia(gh, tool, target, warn)
    toolsWithMedia.push({ ...tool, media: resolvedMedia })
  }

  const assets = {
    css: 'assets/site.css',
    js: 'assets/site.js',
    favicon: 'assets/favicon.svg',
  }

  const model = {
    site: siteMeta,
    tools: toolsWithMedia,
    assets,
  }

  const profileReadme = renderProfileReadme(model)
  const profileDir = path.join(target, 'profile')
  await mkdir(profileDir, { recursive: true })
  await writeFile(path.join(profileDir, 'README.md'), profileReadme, 'utf8')

  if (syncProfilePath) {
    const absProfile = path.resolve(syncProfilePath)
    await mkdir(path.dirname(absProfile), { recursive: true })
    await writeFile(absProfile, profileReadme, 'utf8')
    log(`Synced profile README -> ${absProfile}`)
  }

  if (profileOnly) {
    return {
      out: target,
      tools: toolsWithMedia,
      profileReadme,
      warnings,
      contentHash: sha256(profileReadme),
    }
  }

  const assetHashes = await copyAssets(target)
  const indexHtml = renderPage(model)
  const notFoundHtml = renderNotFound(siteMeta, assets)

  await writeFile(path.join(target, 'index.html'), indexHtml, 'utf8')
  await writeFile(path.join(target, '404.html'), notFoundHtml, 'utf8')

  const manifestPayload = {
    site: { title: siteMeta.title, url: siteMeta.url },
    assets: assetHashes,
    profileHash: sha256(profileReadme),
    indexHash: sha256(indexHtml),
    notFoundHash: sha256(notFoundHtml),
    tools: toolsWithMedia.map((t) => ({
      id: t.id,
      slug: t.slug,
      source: t.source,
      visibility: t.visibility,
      name: t.name,
      category: t.category,
      version: t.version,
      updatedAt: t.updatedAt,
      bookmarkletHash: t.bookmarklet?.code ? sha256(t.bookmarklet.code) : null,
      mediaHash: t.media?.hash || null,
    })),
  }

  const contentHash = sha256(JSON.stringify(manifestPayload))
  const buildManifest = {
    contentHash,
    generatedAt: new Date().toISOString(),
    ...manifestPayload,
  }
  await writeFile(path.join(target, 'build.json'), JSON.stringify(buildManifest, null, 2) + '\n', 'utf8')

  log(`Built ${toolsWithMedia.length} project(s) into ${target} (${contentHash.slice(0, 12)})`)
  return {
    out: target,
    tools: toolsWithMedia,
    buildManifest,
    contentHash,
    warnings,
  }
}

function parseCliArgs(argv) {
  const opts = { profileOnly: false, syncProfilePath: '' }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--profile-only') {
      opts.profileOnly = true
    } else if (arg === '--sync-profile' && argv[i + 1]) {
      opts.syncProfilePath = argv[i + 1]
      i += 1
    }
  }
  return opts
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
if (isMain) {
  const cli = parseCliArgs(process.argv.slice(2))
  build(cli).catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
}

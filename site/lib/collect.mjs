import { formatDate, humanizeRepoName, safeUrl, slugify, stripMarkdown } from './text.mjs'

const BADGE_URL_RE = /(shields\.io|capsule-render\.vercel\.app|badgen\.net|img\.shields\.io|badge\.svg)/i
const BOOKMARKLET_CANDIDATE_RE = /(\.bookmarklet\.txt$|^bookmarklet\.txt$|Bookmarklet.*\.js$)/i

function isProfileOrMetaRepo(owner, repoName) {
  const o = owner.toLowerCase()
  const r = repoName.toLowerCase()
  return r === o || r === '.github' || r === `${o}.github.io`
}

function firstReadmeParagraph(readme) {
  if (!readme) return ''
  const blocks = String(readme).split(/\r?\n\s*\r?\n/)
  for (const block of blocks) {
    const trimmed = block.trim()
    if (!trimmed) continue
    if (/^#{1,6}\s/.test(trimmed)) continue
    if (/^!\[/.test(trimmed)) continue
    if (/^<(p|div|table|img|h\d|a)\b/i.test(trimmed)) continue
    const clean = stripMarkdown(trimmed)
    if (clean.length >= 20) {
      return clean.length > 180 ? `${clean.slice(0, 177).trimEnd()}...` : clean
    }
  }
  return ''
}

function extractFirstReadmeImage(readme, owner, repo, defaultBranch) {
  if (!readme) return null
  const candidates = []
  const mdImg = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
  for (const match of readme.matchAll(mdImg)) {
    candidates.push({ alt: match[1] || '', rawUrl: match[2] })
  }
  const htmlImg = /<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi
  for (const match of readme.matchAll(htmlImg)) {
    const altMatch = match[0].match(/\balt=["']([^"']*)["']/i)
    candidates.push({ alt: altMatch?.[1] || '', rawUrl: match[1] })
  }

  for (const cand of candidates) {
    const raw = cand.rawUrl.trim()
    if (!raw || BADGE_URL_RE.test(raw)) continue
    if (/\.svg(\?.*)?$/i.test(raw) && /badge|shield|logo|icon/i.test(raw)) continue
    if (/^https?:\/\//i.test(raw)) {
      const verified = safeUrl(raw)
      if (verified) return { kind: 'image', url: verified, alt: cand.alt }
    } else {
      const cleanPath = raw.replace(/^\.?\//, '')
      return {
        kind: 'image',
        repoPath: cleanPath,
        url: `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(defaultBranch || 'main')}/${cleanPath}`,
        alt: cand.alt,
      }
    }
  }
  return null
}

function normalizeBookmarkletCode(raw, { warn, fullName }) {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (!trimmed.startsWith('javascript:')) {
    warn?.(`Bookmarklet file for ${fullName} does not start with javascript:; skipping drag button.`)
    return ''
  }
  return trimmed
}

/**
 * Discover non-fork, non-archived public repositories across configured sources.
 * @param {import('./github.mjs').GitHub} gh
 * @param {object} config
 * @param {object} [options]
 * @param {string} [options.selfRepo]
 * @param {string[]} [options.only]
 */
export async function discoverRepos(gh, config, { selfRepo = '', only = [] } = {}) {
  const sources = Array.isArray(config.sources) ? config.sources : []
  const excluded = new Set((config.exclude || []).map((s) => String(s).toLowerCase()))
  const selfLower = String(selfRepo || '').toLowerCase()
  const onlySet = new Set((only || []).map((s) => String(s).toLowerCase()).filter(Boolean))

  const seen = new Set()
  const repos = []

  for (const src of sources) {
    const owner = src.owner
    const type = src.type === 'org' ? 'org' : 'user'
    const list = await gh.listRepos(owner, type)
    for (const repo of list) {
      if (!repo || repo.fork || repo.archived || repo.private) continue
      const fullName = repo.full_name || `${owner}/${repo.name}`
      const fullLower = fullName.toLowerCase()
      if (seen.has(fullLower)) continue
      if (isProfileOrMetaRepo(repo.owner?.login || owner, repo.name)) continue
      if (selfLower && fullLower === selfLower) continue
      if (excluded.has(fullLower) || excluded.has(repo.name.toLowerCase())) continue
      if (onlySet.size > 0 && !onlySet.has(fullLower) && !onlySet.has(repo.name.toLowerCase())) continue

      seen.add(fullLower)
      repos.push(repo)
    }
  }

  return repos
}

/**
 * Collect metadata for one discovered GitHub repository.
 */
export async function collectTool(gh, repo, override = {}, { warn } = {}) {
  const owner = repo.owner?.login || String(repo.full_name || '').split('/')[0]
  const name = repo.name
  const fullName = repo.full_name || `${owner}/${name}`
  const ref = repo.default_branch || 'main'

  const pkgText = await gh.getFileText(owner, name, ref, 'package.json')
  let pkg = null
  if (pkgText) {
    try {
      pkg = JSON.parse(pkgText)
    } catch {
      warn?.(`Invalid package.json in ${fullName}`)
    }
  }

  let version = pkg?.version ? `v${String(pkg.version).replace(/^v/i, '')}` : ''
  if (!version) {
    const tag = await gh.getLatestRelease(owner, name)
    if (tag) version = tag
  }

  const readme = await gh.getReadme(owner, name)

  let bookmarklet = null
  if (override?.bookmarklet !== false) {
    let bmPath = override?.bookmarklet?.path || ''
    if (!bmPath) {
      const rootItems = await gh.listRootContents(owner, name, ref)
      const hit = rootItems.find((item) => item.type === 'file' && BOOKMARKLET_CANDIDATE_RE.test(item.name))
      if (hit) bmPath = hit.path || hit.name
    }
    if (bmPath) {
      const rawBm = await gh.getFileText(owner, name, ref, bmPath)
      const code = normalizeBookmarkletCode(rawBm, { warn, fullName })
      if (code) {
        bookmarklet = {
          path: bmPath,
          label: override?.bookmarklet?.label || override?.name || humanizeRepoName(name),
          code,
          length: code.length,
        }
      } else if (override?.bookmarklet?.path) {
        throw new Error(`Configured bookmarklet missing or invalid for ${fullName}: ${bmPath}`)
      }
    }
  }

  let media = null
  if (override?.video?.localPath || override?.video?.path) {
    media = {
      kind: 'video',
      localPath: override.video.localPath || '',
      repoPath: override.video.path || '',
      alt: override.video.alt || `${override.name || name} demo`,
    }
  } else if (override?.image?.localPath || override?.image?.path || override?.image?.url) {
    media = {
      kind: 'image',
      localPath: override.image.localPath || '',
      repoPath: override.image.path || '',
      url: safeUrl(override.image.url || ''),
      alt: override.image.alt || `${override.name || name} preview`,
      width: override.image.width || 0,
      height: override.image.height || 0,
    }
  } else {
    media = extractFirstReadmeImage(readme, owner, name, ref)
  }

  const tagline =
    override?.tagline ||
    repo.description ||
    firstReadmeParagraph(readme) ||
    'Open-source utility from West Side Labs.'

  const rawTags = Array.isArray(override?.tags)
    ? override.tags
    : [repo.language, ...(Array.isArray(repo.topics) ? repo.topics.slice(0, 2) : [])].filter(Boolean)

  return {
    id: fullName,
    slug: override?.slug || slugify(name),
    source: 'github',
    visibility: 'public',
    owner,
    repo: name,
    defaultBranch: ref,
    name: override?.name || humanizeRepoName(name),
    category: override?.category || 'Open Source',
    icon: override?.icon || 'code',
    tagline,
    credit: override?.credit || '',
    tip: override?.tip || '',
    status: override?.status || '',
    featured: override?.featured !== false,
    version,
    tags: [...new Set(rawTags.map((t) => String(t).trim()).filter(Boolean))].slice(0, 4),
    stars: Number(repo.stargazers_count || 0),
    updatedAt: formatDate(repo.pushed_at || repo.updated_at),
    repoUrl: safeUrl(repo.html_url || `https://github.com/${fullName}`),
    demoUrl: safeUrl(override?.demoUrl || repo.homepage || ''),
    bookmarklet,
    media,
  }
}

/**
 * Convert curated/private entries in config.tools into normalized tool records.
 */
export function collectCuratedTools(config, { only = [] } = {}) {
  const toolsObj = config?.tools || {}
  const onlySet = new Set((only || []).map((s) => String(s).toLowerCase()).filter(Boolean))
  const list = []

  for (const [id, entry] of Object.entries(toolsObj)) {
    if (!entry) continue
    const isCurated = entry.source === 'curated' || entry.visibility === 'private' || id.startsWith('curated/')
    if (!isCurated) continue
    if (onlySet.size > 0 && !onlySet.has(id.toLowerCase()) && !onlySet.has((entry.slug || '').toLowerCase())) {
      continue
    }
    const rawSlug = entry.slug || id.replace(/^curated\//, '')
    let media = null
    if (entry.video?.localPath) {
      media = { kind: 'video', localPath: entry.video.localPath, alt: entry.video.alt || `${entry.name} demo` }
    } else if (entry.image?.localPath || entry.image?.url) {
      media = {
        kind: 'image',
        localPath: entry.image.localPath || '',
        url: safeUrl(entry.image.url || ''),
        alt: entry.image.alt || `${entry.name} preview`,
      }
    }

    list.push({
      id,
      slug: slugify(rawSlug),
      source: 'curated',
      visibility: entry.visibility === 'public' ? 'public' : 'private',
      owner: config?.site?.author || 'West Side Labs',
      repo: '',
      defaultBranch: '',
      name: entry.name || humanizeRepoName(rawSlug),
      category: entry.category || 'Lab Builds',
      icon: entry.icon || 'cpu',
      tagline: entry.tagline || '',
      credit: entry.credit || '',
      tip: entry.tip || '',
      status: entry.status || 'Private Lab',
      featured: entry.featured !== false,
      version: entry.version || '',
      tags: Array.isArray(entry.tags) ? entry.tags.slice(0, 4) : [],
      stars: 0,
      updatedAt: entry.updatedAt || '',
      repoUrl: safeUrl(entry.repoUrl || ''),
      demoUrl: safeUrl(entry.demoUrl || ''),
      bookmarklet: null,
      media,
    })
  }

  return list
}

/**
 * Sort tools by explicit config.order index, then updatedAt descending, then name.
 */
export function sortTools(tools, order = []) {
  const rank = new Map()
  order.forEach((id, idx) => rank.set(String(id).toLowerCase(), idx))

  return [...tools].sort((a, b) => {
    const ra = rank.has(a.id.toLowerCase()) ? rank.get(a.id.toLowerCase()) : Number.MAX_SAFE_INTEGER
    const rb = rank.has(b.id.toLowerCase()) ? rank.get(b.id.toLowerCase()) : Number.MAX_SAFE_INTEGER
    if (ra !== rb) return ra - rb
    if (a.updatedAt !== b.updatedAt) return b.updatedAt.localeCompare(a.updatedAt)
    return a.name.localeCompare(b.name)
  })
}

import { esc, safeUrl, slugify } from './text.mjs'

export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https:",
  "media-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const ICONS = {
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/>',
  sparkles: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/><path d="M5 17l.9 2.1L8 20l-2.1.9L5 23l-.9-2.1L2 20l2.1-.9L5 17z"/><path d="M19 2l.7 1.6L21.3 4.3l-1.6.7L19 6.6l-.7-1.6-1.6-.7 1.6-.7L19 2z"/>',
  network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.8 7.2L6.2 15.8M13.2 7.2l4.6 8.6M7.5 18h9"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
  diagram: '<rect x="2" y="3" width="7" height="5" rx="1"/><rect x="15" y="3" width="7" height="5" rx="1"/><rect x="8.5" y="16" width="7" height="5" rx="1"/><path d="M9 5.5h6M5.5 8v4.5h13V8M12 12.5V16"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="13" y1="4" x2="11" y2="20"/>',
}

function renderGlyph(iconName, cls = 'icon') {
  const body = ICONS[iconName] || ICONS.code
  return `<svg class="${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}

function renderMedia(tool, index) {
  const num = String(index + 1).padStart(2, '0')
  const m = tool.media
  if (m && m.sitePath && m.kind === 'video') {
    return `<video src="${esc(m.sitePath)}" autoplay loop muted playsinline preload="metadata" aria-label="${esc(m.alt || tool.name)}"></video>`
  }
  if (m && (m.sitePath || m.url)) {
    const src = m.sitePath || m.url
    const dims = Number(m.width) > 0 && Number(m.height) > 0
      ? ` width="${Number(m.width)}" height="${Number(m.height)}"`
      : ''
    return `<img src="${esc(src)}" alt="${esc(m.alt || `${tool.name} preview`)}" loading="lazy" decoding="async"${dims}>`
  }

  const label = tool.visibility === 'private' ? 'PRIVATE LAB' : (tool.owner || 'OPEN SOURCE').toUpperCase()
  return `<div class="media media-cover" data-accent="${esc(tool.icon || 'code')}" aria-hidden="true">
    <svg class="cover-svg" viewBox="0 0 480 240" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="grid-${esc(tool.slug)}" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" stroke-opacity="0.12" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="480" height="240" fill="url(#grid-${esc(tool.slug)})"/>
      <circle cx="400" cy="48" r="90" fill="currentColor" fill-opacity="0.08"/>
      <circle cx="96" cy="210" r="70" fill="currentColor" fill-opacity="0.06"/>
      <text x="28" y="42" class="cover-kicker">${esc(num)} · ${esc(label)}</text>
      <g transform="translate(204 72) scale(3)">${ICONS[tool.icon] || ICONS.code}</g>
      <text x="28" y="212" class="cover-title">${esc(tool.name)}</text>
    </svg>
  </div>`
}

function renderCard(tool, index) {
  const num = String(index + 1).padStart(2, '0')
  const categorySlug = slugify(tool.category || 'general')
  const titleHtml = tool.repoUrl
    ? `<a class="card-title-link" href="${esc(tool.repoUrl)}" target="_blank" rel="noopener noreferrer">${esc(tool.name)}</a>`
    : `<span>${esc(tool.name)}</span>`

  const badgeHtml = tool.visibility === 'private'
    ? `<span class="pill pill-private">${esc(tool.status || 'Private Lab')}</span>`
    : tool.version
      ? `<span class="pill pill-version">${esc(tool.version)}</span>`
      : `<span class="pill pill-public">Public</span>`

  const tagsHtml = Array.isArray(tool.tags) && tool.tags.length > 0
    ? `<ul class="tags" aria-label="Technologies">${tool.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
    : ''

  const footerItems = []
  if (tool.bookmarklet?.code) {
    footerItems.push(
      `<a class="btn btn-bookmarklet" href="${esc(tool.bookmarklet.code)}" draggable="true" title="Drag onto your bookmarks bar to install ${esc(tool.bookmarklet.label)}">${renderGlyph('code', 'btn-icon')}<span>${esc(tool.bookmarklet.label)}</span></a>`,
    )
  }
  if (tool.repoUrl) {
    footerItems.push(
      `<a class="btn btn-secondary" href="${esc(tool.repoUrl)}" target="_blank" rel="noopener noreferrer">View on GitHub</a>`,
    )
  }
  if (tool.demoUrl && tool.demoUrl !== tool.repoUrl) {
    footerItems.push(
      `<a class="btn btn-ghost" href="${esc(tool.demoUrl)}" target="_blank" rel="noopener noreferrer">Live Demo</a>`,
    )
  }
  if (footerItems.length === 0) {
    footerItems.push(
      `<span class="lab-note">${renderGlyph('cpu', 'btn-icon')}<span>${esc(tool.status || 'Private Lab Build')}</span></span>`,
    )
  }

  return `<article class="card" id="${esc(tool.slug)}" data-category="${esc(categorySlug)}" data-visibility="${esc(tool.visibility)}">
    ${renderMedia(tool, index)}
    <header class="card-header">
      <div class="card-meta">
        <span class="kicker">${esc(num)} / ${esc((tool.category || 'Project').toUpperCase())}</span>
        ${badgeHtml}
      </div>
      <h2>${titleHtml}</h2>
    </header>
    <div class="card-content">
      <p>${esc(tool.tagline)}</p>
      ${tagsHtml}
    </div>
    <footer class="card-footer">
      ${footerItems.join('\n      ')}
    </footer>
  </article>`
}

/**
 * Render the main West Side Labs toolkit page HTML.
 * @param {object} model
 */
export function renderPage(model) {
  const { site, tools, assets } = model
  const canonical = safeUrl(site.url)
  const hasBookmarklets = tools.some((t) => Boolean(t.bookmarklet?.code))
  const categories = [...new Set(tools.map((t) => t.category || 'Open Source'))]
  const publicCount = tools.filter((t) => t.visibility === 'public').length
  const privateCount = tools.filter((t) => t.visibility === 'private').length
  const credits = tools.filter((t) => t.credit).map((t) => `<p>${esc(t.credit)}</p>`).join('\n      ')

  const head = `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="${esc(CSP)}">
  <title>${esc(site.title)}</title>
  <meta name="description" content="${esc(site.subtitle || site.description || '')}">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b0f14">
  <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f8f7f4">
  ${canonical ? `<link rel="canonical" href="${esc(canonical)}">\n  ` : ''}<link rel="icon" href="${esc(assets.favicon)}" type="image/svg+xml">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(site.title)}">
  <meta property="og:description" content="${esc(site.subtitle || '')}">
  ${canonical ? `<meta property="og:url" content="${esc(canonical)}">\n  ` : ''}<link rel="stylesheet" href="${esc(assets.css)}">
  <script src="${esc(assets.js)}" defer></script>`

  const filterButtons = [
    `<button type="button" class="filter-btn" data-filter="all" aria-pressed="true">All <span class="count">${tools.length}</span></button>`,
    ...categories.map((cat) => {
      const count = tools.filter((t) => (t.category || 'Open Source') === cat).length
      return `<button type="button" class="filter-btn" data-filter="${esc(slugify(cat))}" aria-pressed="false">${esc(cat)} <span class="count">${count}</span></button>`
    }),
  ].join('\n        ')

  const body = `<header class="hero">
    <div class="hero-inner">
      <div class="hero-brand">
        <span class="eyebrow">West Side Labs · Nic West</span>
        <h1>${esc(site.title)}</h1>
        <p class="hero-subtitle">${esc(site.subtitle)}</p>
      </div>
      <div class="hero-side">
        <dl class="stats" aria-label="Toolkit summary">
          <div><dt>Projects</dt><dd>${tools.length}</dd></div>
          <div><dt>Open Source</dt><dd>${publicCount}</dd></div>
          <div><dt>Lab Builds</dt><dd>${privateCount}</dd></div>
        </dl>
        <nav class="hero-links" aria-label="External profiles">
          ${safeUrl(site.orgUrl) ? `<a href="${esc(site.orgUrl)}" target="_blank" rel="noopener noreferrer">West-Side-Labs</a>` : ''}
          ${safeUrl(site.githubProfile) ? `<a href="${esc(site.githubProfile)}" target="_blank" rel="noopener noreferrer">@nwest88</a>` : ''}
          ${safeUrl(site.linkedinUrl) ? `<a href="${esc(site.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>` : ''}
        </nav>
      </div>
    </div>
  </header>

  <main class="page">
    <section class="controls" aria-label="Project filters">
      <div class="filters" role="toolbar" aria-label="Filter projects by category">
        ${filterButtons}
      </div>
      <p class="results-status" id="results-status" aria-live="polite">Showing ${tools.length} of ${tools.length} projects</p>
    </section>

    ${hasBookmarklets ? '<p class="bookmarklet-note" id="howto">Bookmarklet tools can be dragged straight onto your browser bookmarks bar.</p>' : ''}

    <section class="grid" aria-label="Projects">
      ${tools.map((tool, idx) => renderCard(tool, idx)).join('\n      ')}
    </section>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <p>${esc(site.disclaimer)}</p>
      ${credits}
    </div>
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>`

  return `<!doctype html>
<html lang="en">
<head>
  ${head}
</head>
<body>
  ${body}
</body>
</html>
`
}

/** Render a clean 404 page using the same stylesheet and CSP. */
export function renderNotFound(site, assets) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="${esc(CSP)}">
  <title>Not Found · ${esc(site.title)}</title>
  <meta name="color-scheme" content="light dark">
  <link rel="icon" href="${esc(assets.favicon)}" type="image/svg+xml">
  <link rel="stylesheet" href="${esc(assets.css)}">
</head>
<body>
  <main class="not-found">
    <p class="eyebrow">404</p>
    <h1>Page not found</h1>
    <p>That route does not exist on ${esc(site.title)}.</p>
    <p><a class="btn btn-secondary" href="./">Back to toolkit</a></p>
  </main>
</body>
</html>
`
}

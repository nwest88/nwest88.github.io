import assert from 'node:assert/strict'
import test from 'node:test'
import { renderProfileReadme } from '../lib/profile.mjs'
import { CSP, renderPage } from '../lib/render.mjs'
import { esc } from '../lib/text.mjs'

test('renderPage escapes XSS, includes strict CSP and light dark color-scheme, and renders variants', () => {
  const html = renderPage({
    site: {
      title: 'West Side Labs',
      subtitle: 'Lab <script>alert(1)</script>',
      url: 'https://west-side-labs.github.io/',
      orgUrl: 'https://github.com/West-Side-Labs',
      githubProfile: 'https://github.com/nwest88',
      disclaimer: 'Independent lab.',
    },
    assets: {
      css: 'assets/site.css',
      js: 'assets/site.js',
      favicon: 'assets/favicon.svg',
    },
    tools: [
      {
        id: 'curated/ai-os',
        slug: 'ai-os',
        visibility: 'private',
        status: 'Private Lab',
        name: 'AI-OS',
        category: 'AI & Agents',
        icon: 'cpu',
        tagline: 'Durable memory <img src=x onerror=alert(1)>',
        tags: ['Python', 'MAPS'],
      },
      {
        id: 'nwest88/bm',
        slug: 'bm',
        visibility: 'public',
        version: 'v1.0.0',
        name: 'Form Helper',
        category: 'Dynamics 365',
        icon: 'code',
        tagline: 'Quick helper.',
        tags: ['JavaScript'],
        repoUrl: 'https://github.com/nwest88/bm',
        bookmarklet: {
          label: 'Form Helper',
          code: 'javascript:(() => {})()',
        },
      },
    ],
  })

  assert.match(html, new RegExp(esc(CSP).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(html, /<meta name="color-scheme" content="light dark">/)
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/)
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/)
  assert.match(html, /class="btn btn-bookmarklet" href="javascript:\(\(\) =&gt; \{\}\)\(\)"/)
  assert.match(html, /Private Lab/)
})

test('renderProfileReadme builds 2-column HTML table synced from featured tools', () => {
  const md = renderProfileReadme({
    site: {
      url: 'https://west-side-labs.github.io/',
    },
    tools: [
      {
        id: 'curated/ai-os',
        slug: 'ai-os',
        visibility: 'private',
        status: 'Private Lab',
        featured: true,
        name: 'AI-OS',
        category: 'AI & Agents',
        tagline: 'Personal OS.',
        tags: ['Python'],
      },
      {
        id: 'nwest88/openrig',
        slug: 'openrig',
        visibility: 'public',
        featured: true,
        name: 'OpenRig',
        category: 'AI & Agents',
        tagline: 'Agent rig.',
        tags: ['Agents'],
        repoUrl: 'https://github.com/nwest88/openrig',
      },
      {
        id: 'nwest88/hidden',
        slug: 'hidden',
        visibility: 'public',
        featured: false,
        name: 'Hidden Tool',
        category: 'Experiments',
        tagline: 'Not featured.',
        tags: ['JS'],
        repoUrl: 'https://github.com/nwest88/hidden',
      },
    ],
  })

  assert.match(md, /https:\/\/west-side-labs\.github\.io\/#ai-os/)
  assert.match(md, /https:\/\/github\.com\/nwest88\/openrig/)
  assert.doesNotMatch(md, /Hidden Tool/)
  assert.match(md, /<table>/)
  assert.match(md, /01 \/ AI &amp; AGENTS/)
  assert.match(md, /02 \/ AI &amp; AGENTS/)
})

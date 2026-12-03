import assert from 'node:assert/strict'
import test from 'node:test'
import { collectCuratedTools, collectTool, discoverRepos, sortTools } from '../lib/collect.mjs'

function makeFakeGitHub({ reposByOwner = {}, files = {}, readmes = {}, releases = {}, rootDirs = {} } = {}) {
  return {
    async listRepos(owner) {
      return reposByOwner[owner] || []
    },
    async listRootContents(owner, repo) {
      return rootDirs[`${owner}/${repo}`] || []
    },
    async getFileText(owner, repo, _ref, filePath) {
      return files[`${owner}/${repo}/${filePath}`] ?? null
    },
    async getFileBuffer(owner, repo, _ref, filePath) {
      const val = files[`${owner}/${repo}/${filePath}`]
      return val != null ? Buffer.from(val) : null
    },
    async getReadme(owner, repo) {
      return readmes[`${owner}/${repo}`] ?? null
    },
    async getLatestRelease(owner, repo) {
      return releases[`${owner}/${repo}`] ?? null
    },
  }
}

test('discoverRepos aggregates org + user repos and filters forks, archived, profile, selfRepo, and excludes', async () => {
  const gh = makeFakeGitHub({
    reposByOwner: {
      'West-Side-Labs': [
        { name: 'omi', full_name: 'West-Side-Labs/omi', owner: { login: 'West-Side-Labs' }, fork: false, archived: false },
        { name: 'west-side-labs.github.io', full_name: 'West-Side-Labs/west-side-labs.github.io', owner: { login: 'West-Side-Labs' }, fork: false, archived: false },
        { name: '.github', full_name: 'West-Side-Labs/.github', owner: { login: 'West-Side-Labs' }, fork: false, archived: false },
      ],
      nwest88: [
        { name: 'nwest88', full_name: 'nwest88/nwest88', owner: { login: 'nwest88' }, fork: false, archived: false },
        { name: 'openrig', full_name: 'nwest88/openrig', owner: { login: 'nwest88' }, fork: false, archived: false },
        { name: 'forked-repo', full_name: 'nwest88/forked-repo', owner: { login: 'nwest88' }, fork: true, archived: false },
        { name: 'old-repo', full_name: 'nwest88/old-repo', owner: { login: 'nwest88' }, fork: false, archived: true },
        { name: 'Learning', full_name: 'nwest88/Learning', owner: { login: 'nwest88' }, fork: false, archived: false },
      ],
    },
  })

  const config = {
    sources: [
      { owner: 'West-Side-Labs', type: 'org' },
      { owner: 'nwest88', type: 'user' },
    ],
    exclude: ['nwest88/Learning'],
  }

  const found = await discoverRepos(gh, config, { selfRepo: 'West-Side-Labs/west-side-labs.github.io' })
  assert.deepEqual(found.map((r) => r.full_name), ['West-Side-Labs/omi', 'nwest88/openrig'])
})

test('collectTool detects bookmarklet, package version, and ignores badge images in README', async () => {
  const gh = makeFakeGitHub({
    files: {
      'nwest88/DemoTool/package.json': JSON.stringify({ version: '1.4.2' }),
      'nwest88/DemoTool/demo.bookmarklet.txt': 'javascript:(() => { alert("hi"); })();',
    },
    rootDirs: {
      'nwest88/DemoTool': [
        { type: 'file', name: 'demo.bookmarklet.txt', path: 'demo.bookmarklet.txt' },
      ],
    },
    readmes: {
      'nwest88/DemoTool': [
        '![badge](https://img.shields.io/badge/build-pass-green)',
        '',
        'A handy browser utility for Dynamics 365 forms.',
        '',
        '![screenshot](docs/screen.png)',
      ].join('\n'),
    },
  })

  const repo = {
    name: 'DemoTool',
    full_name: 'nwest88/DemoTool',
    owner: { login: 'nwest88' },
    default_branch: 'main',
    html_url: 'https://github.com/nwest88/DemoTool',
    language: 'TypeScript',
    pushed_at: '2026-11-20T12:00:00Z',
  }

  const tool = await collectTool(gh, repo, {}, { warn: () => {} })
  assert.equal(tool.version, 'v1.4.2')
  assert.equal(tool.bookmarklet?.code, 'javascript:(() => { alert("hi"); })();')
  assert.equal(tool.media?.repoPath, 'docs/screen.png')
  assert.match(tool.tagline, /handy browser utility/)
})

test('collectTool rejects invalid bookmarklet prefix with warning when auto-discovered', async () => {
  const warnings = []
  const gh = makeFakeGitHub({
    files: {
      'nwest88/BadBm/tool.bookmarklet.txt': 'console.log("missing prefix")',
    },
    rootDirs: {
      'nwest88/BadBm': [{ type: 'file', name: 'tool.bookmarklet.txt', path: 'tool.bookmarklet.txt' }],
    },
  })

  const tool = await collectTool(
    gh,
    { name: 'BadBm', full_name: 'nwest88/BadBm', owner: { login: 'nwest88' }, default_branch: 'main' },
    {},
    { warn: (m) => warnings.push(m) },
  )
  assert.equal(tool.bookmarklet, null)
  assert.equal(warnings.length, 1)
})

test('collectCuratedTools and sortTools merge private builds with explicit ordering', () => {
  const config = {
    site: { author: 'Nic West' },
    order: ['curated/ai-os', 'nwest88/openrig'],
    tools: {
      'curated/ai-os': {
        source: 'curated',
        visibility: 'private',
        name: 'AI-OS',
        category: 'AI & Agents',
        tagline: 'Personal AI OS.',
        tags: ['Python', 'MAPS'],
      },
      'nwest88/openrig': {
        name: 'OpenRig',
      },
    },
  }

  const curated = collectCuratedTools(config)
  assert.equal(curated.length, 1)
  assert.equal(curated[0].visibility, 'private')

  const sorted = sortTools(
    [
      { id: 'nwest88/zeta', name: 'Zeta', updatedAt: '2026-10-01' },
      { id: 'nwest88/openrig', name: 'OpenRig', updatedAt: '2026-10-20' },
      ...curated,
    ],
    config.order,
  )
  assert.deepEqual(sorted.map((t) => t.id), ['curated/ai-os', 'nwest88/openrig', 'nwest88/zeta'])
})

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from '../build.mjs'

function makeFakeGitHub() {
  return {
    async listRepos(owner) {
      if (owner === 'West-Side-Labs') {
        return [
          {
            name: 'omi',
            full_name: 'West-Side-Labs/omi',
            owner: { login: 'West-Side-Labs' },
            default_branch: 'main',
            html_url: 'https://github.com/West-Side-Labs/omi',
            description: 'Ambient AI companion',
            language: 'Python',
            pushed_at: '2026-11-10T10:00:00Z',
          },
        ]
      }
      return []
    },
    async listRootContents() {
      return []
    },
    async getFileText() {
      return null
    },
    async getFileBuffer() {
      return null
    },
    async getReadme() {
      return '# Omi\n\nAmbient AI companion for screen and audio.'
    },
    async getLatestRelease() {
      return 'v0.2.0'
    },
  }
}

test('build emits deterministic contentHash, index.html, 404.html, build.json, and profile README', async () => {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'wsl-hub-test-'))
  const out1 = path.join(tmpRoot, 'out1')
  const out2 = path.join(tmpRoot, 'out2')
  const syncedProfile = path.join(tmpRoot, 'profile', 'README.md')

  try {
    const config = {
      site: {
        title: 'West Side Labs',
        subtitle: 'Test hub',
        author: 'Nic West',
        url: 'https://west-side-labs.github.io/',
        disclaimer: 'MIT',
      },
      sources: [{ owner: 'West-Side-Labs', type: 'org' }],
      order: ['curated/ai-os', 'West-Side-Labs/omi'],
      tools: {
        'curated/ai-os': {
          source: 'curated',
          visibility: 'private',
          name: 'AI-OS',
          category: 'AI & Agents',
          tagline: 'Personal OS',
          tags: ['Python'],
        },
        'West-Side-Labs/omi': {
          bookmarklet: false,
        },
      },
    }

    const r1 = await build({
      out: out1,
      config,
      github: makeFakeGitHub(),
      syncProfilePath: syncedProfile,
      log: () => {},
    })
    const r2 = await build({
      out: out2,
      config,
      github: makeFakeGitHub(),
      log: () => {},
    })

    assert.equal(r1.contentHash, r2.contentHash)
    const indexHtml = await readFile(path.join(out1, 'index.html'), 'utf8')
    const notFound = await readFile(path.join(out1, '404.html'), 'utf8')
    const manifest = JSON.parse(await readFile(path.join(out1, 'build.json'), 'utf8'))
    const profileMd = await readFile(syncedProfile, 'utf8')

    assert.match(indexHtml, /West Side Labs/)
    assert.match(indexHtml, /AI-OS/)
    assert.match(indexHtml, /v0\.2\.0/)
    assert.match(notFound, /Page not found/)
    assert.equal(manifest.contentHash, r1.contentHash)
    assert.match(profileMd, /Featured Toolkit/)
  } finally {
    await rm(tmpRoot, { recursive: true, force: true })
  }
})

test('build refuses unsafe output path pointing to repo root', async () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  await assert.rejects(
    () =>
      build({
        out: repoRoot,
        config: { site: { title: 'X' }, sources: [{ owner: 'West-Side-Labs', type: 'org' }] },
        github: makeFakeGitHub(),
        log: () => {},
      }),
    /Refusing unsafe output directory/,
  )
})

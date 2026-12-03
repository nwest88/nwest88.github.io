const DEFAULT_API_URL = 'https://api.github.com'

function encodeRepoPath(filePath) {
  return String(filePath)
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

export class GitHub {
  /**
   * @param {object} [options]
   * @param {string} [options.token]
   * @param {string} [options.apiUrl]
   * @param {typeof fetch} [options.fetchImpl]
   * @param {(line: string) => void} [options.log]
   */
  constructor({
    token = '',
    apiUrl = DEFAULT_API_URL,
    fetchImpl = globalThis.fetch,
    log = console.log,
  } = {}) {
    this.token = token
    this.apiUrl = apiUrl.replace(/\/+$/, '')
    this.fetchImpl = fetchImpl
    this.log = log
  }

  async request(endpoint, { accept = 'application/vnd.github+json', allow404 = false } = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${this.apiUrl}${endpoint}`
    const headers = {
      'User-Agent': 'west-side-labs-hub',
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`
    }

    const res = await this.fetchImpl(url, { headers })
    if (allow404 && res.status === 404) {
      return null
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`GitHub API ${res.status} for ${endpoint}: ${body.slice(0, 200)}`)
    }
    return res
  }

  async json(endpoint, options = {}) {
    const res = await this.request(endpoint, options)
    if (!res) return null
    return res.json()
  }

  /**
   * List repositories for an org or user (up to 100 per page, paginated).
   * @param {string} owner
   * @param {'org'|'user'} [type]
   */
  async listRepos(owner, type = 'user') {
    const base = type === 'org'
      ? `/orgs/${encodeURIComponent(owner)}/repos`
      : `/users/${encodeURIComponent(owner)}/repos`
    const all = []
    for (let page = 1; page <= 10; page += 1) {
      const items = await this.json(`${base}?per_page=100&sort=updated&page=${page}`)
      if (!Array.isArray(items) || items.length === 0) break
      all.push(...items)
      if (items.length < 100) break
    }
    return all
  }

  async listRootContents(owner, repo, ref) {
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : ''
    const data = await this.json(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents${query}`,
      { allow404: true },
    )
    return Array.isArray(data) ? data : []
  }

  async getFileBuffer(owner, repo, ref, filePath) {
    const encoded = encodeRepoPath(filePath)
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : ''
    const data = await this.json(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encoded}${query}`,
      { allow404: true },
    )
    if (!data) return null
    if (typeof data.content === 'string' && data.encoding === 'base64') {
      return Buffer.from(data.content.replace(/\s+/g, ''), 'base64')
    }
    if (data.download_url) {
      const raw = await this.request(data.download_url, { accept: '*/*', allow404: true })
      if (!raw) return null
      return Buffer.from(await raw.arrayBuffer())
    }
    return null
  }

  async getFileText(owner, repo, ref, filePath) {
    const buf = await this.getFileBuffer(owner, repo, ref, filePath)
    return buf ? buf.toString('utf8') : null
  }

  async getReadme(owner, repo) {
    const data = await this.json(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`,
      { allow404: true },
    )
    if (!data || typeof data.content !== 'string') return null
    return Buffer.from(data.content.replace(/\s+/g, ''), 'base64').toString('utf8')
  }

  async getLatestRelease(owner, repo) {
    const data = await this.json(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`,
      { allow404: true },
    )
    return data?.tag_name || null
  }
}

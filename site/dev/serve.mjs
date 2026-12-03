#!/usr/bin/env node
// Serves _site/ strictly on 127.0.0.1 for local preview.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..', process.env.SITE_OUT || '_site')
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 8080)

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
}

function fileFor(pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const normalized = path.posix.normalize(`/${decoded}`)
  const file = path.resolve(root, `.${normalized}`)
  const rel = path.relative(root, file)
  return rel.startsWith('..') || path.isAbsolute(rel) ? null : file
}

createServer(async (req, res) => {
  try {
    let file = fileFor(new URL(req.url, 'http://127.0.0.1').pathname)
    if (!file) throw new Error('outside served directory')
    if ((await stat(file).catch(() => null))?.isDirectory()) {
      file = path.join(file, 'index.html')
    }
    const body = await readFile(file)
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(body)
  } catch {
    const body = await readFile(path.join(root, '404.html')).catch(() => 'Not found')
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(body)
  }
}).listen(port, host, () => {
  console.log(`Serving ${path.relative(process.cwd(), root) || root} on http://${host}:${port}`)
})

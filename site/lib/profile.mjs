import { safeUrl } from './text.mjs'

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderCell(tool, index, hubUrl) {
  if (!tool) return '<td width="50%"></td>'
  const num = String(index + 1).padStart(2, '0')
  const category = escHtml((tool.category || 'Project').toUpperCase())
  const targetUrl = safeUrl(tool.repoUrl) || `${hubUrl.replace(/\/+$/, '')}/#${tool.slug}`
  const statusChip = tool.visibility === 'private'
    ? ` <sup><code>${escHtml(tool.status || 'Private Lab')}</code></sup>`
    : ''
  const tags = (tool.tags || [])
    .slice(0, 4)
    .map((t) => `<code>${escHtml(t)}</code>`)
    .join(' ')

  return `<td width="50%" valign="top">
      <sub>${num} / ${category}</sub>
      <h3><a href="${escHtml(targetUrl)}">${escHtml(tool.name)}</a>${statusChip}</h3>
      <p>${escHtml(tool.tagline)}</p>
      <p>${tags}</p>
    </td>`
}

/**
 * Render the single-source GitHub profile README for nwest88/nwest88.
 * Generated from the exact same tool model as the West Side Labs Pages hub.
 */
export function renderProfileReadme(model) {
  const { site, tools } = model
  const hubUrl = safeUrl(site.url) || 'https://west-side-labs.github.io/'
  const featured = tools.filter((t) => t.featured !== false)

  const rows = []
  for (let i = 0; i < featured.length; i += 2) {
    const left = renderCell(featured[i], i, hubUrl)
    const right = renderCell(featured[i + 1], i + 1, hubUrl)
    rows.push(`  <tr>\n    ${left}\n    ${right}\n  </tr>`)
  }

  return `<p align="center">
  <img width="100%" src="https://capsule-render.vercel.app/api?type=waving&amp;color=0:0b0f14,50:1e293b,100:f59e0b&amp;height=220&amp;section=header&amp;text=Nic%20West&amp;fontSize=64&amp;fontColor=f8fafc&amp;fontAlignY=36&amp;desc=West%20Side%20Labs%20%C2%B7%20AI%20Agents%20%26%20Dynamics%20365&amp;descAlignY=58&amp;descSize=18" alt="Nic West - West Side Labs" />
</p>

<p align="center">
  Building practical AI agent systems, Dynamics 365 / Dataverse utilities, and developer tools.<br />
  <a href="${escHtml(hubUrl)}"><strong>Explore the West Side Labs Toolkit &rarr;</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Dynamics%20365-0b0f14?style=for-the-badge&amp;logo=dynamics365&amp;logoColor=38bdf8" alt="Dynamics 365" />
  <img src="https://img.shields.io/badge/Dataverse-0b0f14?style=for-the-badge&amp;logo=dataverse&amp;logoColor=38bdf8" alt="Dataverse" />
  <img src="https://img.shields.io/badge/TypeScript-0b0f14?style=for-the-badge&amp;logo=typescript&amp;logoColor=38bdf8" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Python-0b0f14?style=for-the-badge&amp;logo=python&amp;logoColor=f59e0b" alt="Python" />
  <img src="https://img.shields.io/badge/MCP%20%26%20AI%20Agents-0b0f14?style=for-the-badge&amp;logoColor=f59e0b" alt="MCP and AI Agents" />
</p>

## Featured Toolkit

<table>
${rows.join('\n')}
</table>

<!-- Generated from west-side-labs.github.io/site/config.json — edit there and run npm run build -->
`
}

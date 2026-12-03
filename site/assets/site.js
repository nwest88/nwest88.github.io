const buttons = [...document.querySelectorAll('.filter-btn')]
const cards = [...document.querySelectorAll('.card')]
const statusEl = document.getElementById('results-status')
const toastEl = document.getElementById('toast')
let toastTimer = null

function showToast(message) {
  if (!toastEl) return
  toastEl.textContent = message
  toastEl.hidden = false
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastEl.hidden = true
  }, 4200)
}

function applyFilter(filter) {
  let visible = 0
  for (const card of cards) {
    const match = filter === 'all' || card.dataset.category === filter
    card.hidden = !match
    if (match) visible += 1
  }
  for (const btn of buttons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter))
  }
  if (statusEl) {
    statusEl.textContent = `Showing ${visible} of ${cards.length} projects`
  }
}

for (const btn of buttons) {
  btn.addEventListener('click', () => {
    applyFilter(btn.dataset.filter || 'all')
  })
}

document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('a.btn-bookmarklet') : null
  if (!link) return
  event.preventDefault()
  showToast('Drag this button onto your bookmarks bar — do not click it here.')
})

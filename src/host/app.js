// Пуска се веднъж при старт: клавиши, влачене на файлове, автоматично запазване, последният епизод.
import { ui } from './settings.js'
import { installKeys } from './keys.js'
import { startAutosave, restoreLast, flush } from './episodes.js'

let started = null

function hasFiles (e) { return [...(e.dataTransfer?.types || [])].includes('Files') }

export function initApp () {
  if (started) return started
  installKeys()

  // влачене на файл над прозореца → показва зоните на сцената
  let depth = 0
  window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; depth++; ui.dragging = true })
  window.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) ui.dragging = false })
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault() })
  window.addEventListener('drop', e => { e.preventDefault(); depth = 0; ui.dragging = false })

  // не губи работа: запази веднага при скриване на таба; питай, преди да затвориш по време на запис
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
  window.addEventListener('beforeunload', e => {
    if (ui.recording || ui.countdown || !ui.episode.saved) { flush(); e.preventDefault(); e.returnValue = '' }
  })

  started = restoreLast().then(ok => { startAutosave(); return ok })
  return started
}

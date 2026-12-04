// Епизоди: настройки, пътечка „Кукловод“ и звуковите файлове се пазят в браузъра (IndexedDB).
// Записва се автоматично 1,5 сек след всяка промяна. Последният епизод се отваря при старт.
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, P, ui, DEFAULTS, applySettings } from './settings.js'
import { CHANNELS, getFiles, loadFile, clearAll, stop } from './mixer.js'
import { exportEvents, setEvents, clearEvents } from './performance.js'
import { resetLive } from './actions.js'

const DB = 'ug-puppeteer'
const LAST = 'ug-last-episode'
let dbp = null

function db () {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('episodes', { keyPath: 'id' })
        r.result.createObjectStore('files') // ключ: `${епизод}:${пътечка}`
      }
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  }
  return dbp
}

function tx (store, mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode), s = t.objectStore(store)
    const res = fn(s)
    t.oncomplete = () => resolve(res?.result ?? res)
    t.onerror = () => reject(t.error)
  }))
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const savedBlobs = {} // пътечка → Blob, който вече е записан (за да не пишем големи файлове всеки път)
let suspend = false
let timer = 0

export async function listEpisodes () {
  try {
    const all = await tx('episodes', 'readonly', s => s.getAll())
    return (all || []).sort((a, b) => b.updated - a.updated)
  } catch { return [] }
}

export async function saveEpisode () {
  if (!ui.episode.id) ui.episode.id = newId()
  const id = ui.episode.id
  const f = getFiles()
  const fileMeta = {}
  try {
    for (const ch of CHANNELS) {
      if (f[ch]) {
        fileMeta[ch] = f[ch].name
        if (savedBlobs[ch] !== f[ch].blob) {
          await tx('files', 'readwrite', s => s.put(f[ch].blob, `${id}:${ch}`))
          savedBlobs[ch] = f[ch].blob
        }
      } else if (savedBlobs[ch]) {
        await tx('files', 'readwrite', s => s.delete(`${id}:${ch}`))
        delete savedBlobs[ch]
      }
    }
    await tx('episodes', 'readwrite', s => s.put({
      id,
      name: ui.episode.name,
      updated: Date.now(),
      dur: ui.dur,
      settings: JSON.parse(JSON.stringify(S)),
      perf: exportEvents(),
      files: fileMeta
    }))
    localStorage.setItem(LAST, id)
    ui.episode.saved = true
  } catch {
    ui.episode.saved = false
    Notify.create({ message: 'Епизодът не можа да се запази', caption: 'Браузърът няма място или е в частен режим.', color: 'negative', position: 'top' })
  }
}

/** Записва чакащите промени, преди да сменим епизода. */
async function flush () {
  clearTimeout(timer)
  if (!ui.episode.saved && ui.episode.id) await saveEpisode()
}

export async function openEpisode (id) {
  await flush()
  try {
    const ep = await tx('episodes', 'readonly', s => s.get(id))
    if (!ep) return false
    suspend = true
    stop()
    clearAll()
    for (const k in savedBlobs) delete savedBlobs[k]
    applySettings(ep.settings)
    setEvents(ep.perf)
    resetLive()
    ui.episode = { id: ep.id, name: ep.name, saved: true }
    for (const ch of CHANNELS) {
      if (!ep.files?.[ch]) continue
      const blob = await tx('files', 'readonly', s => s.get(`${id}:${ch}`))
      if (blob) { loadFile(ch, blob, ep.files[ch], false); savedBlobs[ch] = blob }
    }
    localStorage.setItem(LAST, id)
    return true
  } catch {
    return false
  } finally {
    setTimeout(() => { suspend = false }, 50)
  }
}

export async function deleteEpisode (id) {
  await tx('episodes', 'readwrite', s => s.delete(id))
  await tx('files', 'readwrite', s => { for (const ch of CHANNELS) s.delete(`${id}:${ch}`) })
  if (ui.episode.id === id) { ui.episode.id = ''; localStorage.removeItem(LAST) }
}

export async function renameEpisode (id, name) {
  const ep = await tx('episodes', 'readonly', s => s.get(id))
  if (!ep) return
  ep.name = name
  await tx('episodes', 'readwrite', s => s.put(ep))
  if (ui.episode.id === id) ui.episode.name = name
}

/* ---------- шаблони ---------- */

export const TEMPLATES = [
  {
    id: 'narr', icon: 'record_voice_over', title: 'Разказ',
    text: 'Ти разказваш за група. Една кукла, твоят глас, музика по желание.',
    settings: { scene: 'solo', bg: 'basement', nod: 0.4 }
  },
  {
    id: 'intv', icon: 'forum', title: 'Интервю',
    text: 'Ти и гост от групата. Две кукли, всеки със своя глас, гледат се, докато другият говори.',
    settings: { scene: 'duo', bg: 'basement', nod: 0.3 }
  },
  {
    id: 'review', icon: 'album', title: 'Ревю на песен',
    text: 'Песента свири отначало, ти влизаш след интрото. Музиката се приглушава под гласа ти.',
    settings: { scene: 'solo', bg: 'stage', nod: 0.75, duck: true, mix: { music: { vol: 0.8, offset: 0 }, narr: { vol: 1, offset: 10 } } }
  },
  {
    id: 'blank', icon: 'crop_free', title: 'Празен',
    text: 'Всичко по подразбиране. Нагласяш сам.',
    settings: {}
  }
]

/**
 * Нов епизод от шаблон. fields = { name, band, info, guestName, guestRole }.
 * Визията на куклите и името на канала остават от последния епизод.
 */
export async function newEpisode (tplId, fields = {}) {
  await flush()
  const tpl = TEMPLATES.find(t => t.id === tplId) || TEMPLATES[3]
  suspend = true
  stop()
  clearAll()
  for (const k in savedBlobs) delete savedBlobs[k]
  const keep = { host: S.host, guest: S.guest, channel: S.channel, wall: S.wall, fmt: S.fmt, grain: S.grain, scan: S.scan }
  const base = JSON.parse(JSON.stringify(DEFAULTS))
  const merged = { ...base, ...keep, ...tpl.settings, mix: { ...base.mix } }
  for (const ch in tpl.settings.mix || {}) merged.mix[ch] = { ...base.mix[ch], ...tpl.settings.mix[ch] }
  for (const k of ['band', 'info', 'guestName', 'guestRole']) if (fields[k] !== undefined) merged[k] = fields[k]
  applySettings(merged)
  clearEvents()
  resetLive()
  ui.puppet = 'host'
  ui.episode = { id: newId(), name: (fields.name || '').trim() || tpl.title, saved: false }
  P.welcomed = true
  setTimeout(() => { suspend = false; saveEpisode() }, 50)
}

/* ---------- автоматично запазване ---------- */

function schedule () {
  if (suspend) return
  ui.episode.saved = false
  clearTimeout(timer)
  timer = setTimeout(saveEpisode, 1500)
}

export function startAutosave () {
  watch(S, schedule, { deep: true })
  watch(() => [ui.perfVer, ui.episode.name, ...CHANNELS.map(c => ui.ch[c].kind + ui.ch[c].name)], schedule)
}

/** При старт: отваря последния епизод. Връща false, ако няма такъв. */
export async function restoreLast () {
  const id = localStorage.getItem(LAST)
  if (id && await openEpisode(id)) return true
  return false
}

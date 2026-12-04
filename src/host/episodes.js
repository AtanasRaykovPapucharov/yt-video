// Епизоди: настройки, пътечка „Кукловод“ и звуковите файлове се пазят в браузъра (IndexedDB).
// Записва се автоматично 1,5 сек след всяка промяна. Последният епизод се отваря при старт.
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, P, ui, DEFAULTS, applySettings } from './settings.js'
import { CHANNELS, getFiles, loadFile, clearAll, stop } from './mixer.js'
import { exportEvents, setEvents, clearEvents } from './performance.js'
import { resetLive } from './actions.js'
import { t } from '@/i18n/index.js'
import * as cloud from './cloud.js'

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
    // заявка → нейният резултат (undefined, ако записът липсва); иначе — каквото е върнала fn
    t.oncomplete = () => resolve(res instanceof IDBRequest ? res.result : res)
    t.onerror = () => reject(t.error)
  }))
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const savedBlobs = {} // пътечка → Blob, който вече е записан (за да не пишем големи файлове всеки път)
let suspend = false
let timer = 0

async function listLocal () {
  try { return (await tx('episodes', 'readonly', s => s.getAll())) || [] } catch { return [] }
}

/**
 * Всички епизоди: от браузъра и (ако си влязъл) от облака.
 * Всеки има where: 'local' | 'cloud' | 'both'. Грешка в облака не крие локалните.
 */
export async function listEpisodes () {
  const local = await listLocal()
  const map = new Map(local.map(e => [e.id, { ...e, where: 'local' }]))
  if (ui.cloud.user) {
    try {
      for (const r of await cloud.listRemote()) {
        const l = map.get(r.id)
        if (l) map.set(r.id, { ...l, where: 'both', updated: Math.max(l.updated, r.updated), name: r.updated > l.updated ? r.name : l.name })
        else map.set(r.id, { id: r.id, name: r.name, updated: r.updated, dur: r.dur, files: Object.fromEntries(Object.entries(r.files).map(([k, m]) => [k, m.name])), settings: { scene: r.scene }, where: 'cloud' })
      }
    } catch { /* ui.cloud.error е попълнено */ }
  }
  return [...map.values()].sort((a, b) => b.updated - a.updated)
}

/* ---------- облак: качване на заден план ---------- */

let pushTimer = 0
let pushing = Promise.resolve()
function schedulePush (record) {
  if (!ui.cloud.user) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    const files = {}
    const f = getFiles()
    for (const ch of CHANNELS) if (f[ch]) files[ch] = f[ch]
    // по едно качване наведнъж, по ред
    pushing = pushing.then(() => cloud.pushEpisode(record, files)).catch(() => {})
  }, 2500)
}

/** Сваля епизод от облака в браузъра (настройки + звук). */
async function importRemote (id) {
  const { ep, blobs } = await cloud.pullEpisode(id)
  for (const ch in blobs) await tx('files', 'readwrite', s => s.put(blobs[ch].blob, `${id}:${ch}`))
  await tx('episodes', 'readwrite', s => s.put({
    id, name: ep.name, updated: ep.updated, dur: ep.dur, settings: ep.settings, perf: ep.perf,
    files: Object.fromEntries(Object.entries(blobs).map(([ch, b]) => [ch, b.name]))
  }))
}

/** След вход: качва локалните епизоди, които ги няма в облака или са по-нови. */
export async function syncAll () {
  if (!ui.cloud.user) return
  try {
    const remoteList = await cloud.listRemote()
    const byId = new Map(remoteList.map(r => [r.id, r]))
    for (const ep of await listLocal()) {
      const r = byId.get(ep.id)
      if (r && r.updated >= ep.updated) continue
      const files = {}
      for (const ch of CHANNELS) {
        if (!ep.files?.[ch]) continue
        const blob = await tx('files', 'readonly', s => s.get(`${ep.id}:${ch}`))
        if (blob) files[ch] = { blob, name: ep.files[ch] }
      }
      await (pushing = pushing.then(() => cloud.pushEpisode(ep, files)).catch(() => {}))
    }
  } catch { /* ui.cloud.error */ }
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
    const record = {
      id,
      name: ui.episode.name,
      updated: Date.now(),
      dur: ui.dur,
      settings: JSON.parse(JSON.stringify(S)),
      perf: exportEvents(),
      files: fileMeta
    }
    await tx('episodes', 'readwrite', s => s.put(record))
    localStorage.setItem(LAST, id)
    ui.episode.saved = true
    schedulePush(record)
  } catch {
    ui.episode.saved = false
    Notify.create({ message: t('note.saveFail'), caption: t('note.saveFailHint'), color: 'negative', position: 'top' })
  }
}

/** Записва чакащите промени веднага (преди смяна на епизод, при скриване на таба). */
export async function flush () {
  clearTimeout(timer)
  if (!ui.episode.saved && ui.episode.id) await saveEpisode()
}

export async function openEpisode (id) {
  await flush()
  try {
    let ep = await tx('episodes', 'readonly', s => s.get(id))
    // облакът има по-нова версия (или само там го има) — сваля я първо
    if (ui.cloud.user) {
      try {
        if (!ep || cloud.remoteUpdated(id) > ep.updated + 1000 || (!cloud.remoteUpdated(id) && !ep)) {
          ui.cloud.syncing = true
          await importRemote(id)
          ep = await tx('episodes', 'readonly', s => s.get(id))
        }
      } catch {
        Notify.create({ message: t('cloud.pullFail'), color: 'negative', position: 'top' })
      } finally {
        ui.cloud.syncing = false
      }
    }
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

/** where: 'local' — само от браузъра; 'cloud' — само от облака; 'both' — навсякъде. */
export async function deleteEpisode (id, where = 'both') {
  if (where !== 'cloud') {
    await tx('episodes', 'readwrite', s => s.delete(id))
    await tx('files', 'readwrite', s => { for (const ch of CHANNELS) s.delete(`${id}:${ch}`) })
    if (ui.episode.id === id) { ui.episode.id = ''; localStorage.removeItem(LAST) }
  }
  if (where !== 'local' && ui.cloud.user) {
    try { await cloud.deleteRemote(id) } catch { Notify.create({ message: t('cloud.deleteFail'), color: 'negative', position: 'top' }) }
  }
}

export async function renameEpisode (id, name) {
  if (ui.episode.id === id) { ui.episode.name = name; return } // запазва се само
  const ep = await tx('episodes', 'readonly', s => s.get(id))
  if (!ep) return
  ep.name = name
  ep.updated = Date.now()
  await tx('episodes', 'readwrite', s => s.put(ep))
  if (ui.cloud.user) {
    const files = {}
    for (const ch of CHANNELS) {
      if (!ep.files?.[ch]) continue
      const blob = await tx('files', 'readonly', s => s.get(`${id}:${ch}`))
      if (blob) files[ch] = { blob, name: ep.files[ch] }
    }
    pushing = pushing.then(() => cloud.pushEpisode(ep, files)).catch(() => {})
  }
}

/* ---------- шаблони ---------- */

export const TEMPLATES = [
  {
    id: 'narr', icon: 'record_voice_over',
    settings: { scene: 'solo', bg: 'basement', nod: 0.4 }
  },
  {
    id: 'intv', icon: 'forum',
    settings: { scene: 'duo', bg: 'basement', nod: 0.3 }
  },
  {
    id: 'review', icon: 'album',
    settings: { scene: 'solo', bg: 'stage', nod: 0.75, duck: true, mix: { music: { vol: 0.8, offset: 0 }, narr: { vol: 1, offset: 10 } } }
  },
  {
    id: 'blank', icon: 'crop_free',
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
  clearEvents(true)
  resetLive()
  ui.puppet = 'host'
  ui.episode = { id: newId(), name: (fields.name || '').trim() || t(`tpl.${tpl.id}.title`), saved: false }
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

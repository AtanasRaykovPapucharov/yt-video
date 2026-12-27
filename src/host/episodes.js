// Епизоди: настройки, пътечка „Кукловод“ и звуковите файлове се пазят в браузъра (IndexedDB).
// Записва се автоматично 1,5 сек след всяка промяна. Последният епизод се отваря при старт.
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, P, ui, DEFAULTS, applySettings } from './settings.js'
import { CHANNELS, getFiles, registerFile, clearAll, stop, syncUi } from './mixer.js'
import { usedFiles, newClipId } from './clips.js'
import { getImages, registerImage, usedImages, clearImages, isImage, lookImages } from './photos.js'
import { getVideos, registerVideo, usedVideos, clearVideos } from './media.js'
import { exportEvents, setEvents, clearEvents } from './performance.js'
import { resetLive } from './actions.js'
import { t } from '@/i18n/index.js'
import * as cloud from './cloud.js'

const DB = 'ug-puppeteer'
const LAST = 'ug-last-episode'
// резервно копие на незапазените промени (синхронно — оцелява при затваряне на таба точно след промяна)
const PENDING = 'ug-pending'
const readPending = () => { try { return JSON.parse(localStorage.getItem(PENDING) || 'null') } catch { return null } }
function writePending () {
  try { localStorage.setItem(PENDING, JSON.stringify({ id: ui.episode.id, at: Date.now(), name: ui.episode.name, settings: S, perf: exportEvents() })) } catch { /* пълно */ }
}
let dbp = null

function db () {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('episodes', { keyPath: 'id' })
        r.result.createObjectStore('files') // ключ: `${епизод}:${файл}` (стари епизоди: `${епизод}:${пътечка}`)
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
const savedBlobs = {} // файл → Blob, който вече е записан (за да не пишем големи файлове всеки път)
let suspend = false
let timer = 0
let changes = 0 // расте при всяка промяна; запазване, започнало преди промяна, не я обявява за запазена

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

/** Звукът на записан епизод: { файл: { blob, name } } */
async function blobsOf (ep) {
  const out = {}
  for (const k in ep.files || {}) {
    const blob = await tx('files', 'readonly', s => s.get(`${ep.id}:${k}`))
    if (blob) out[k] = { blob, name: ep.files[k] }
  }
  return out
}

/** Звукът, който ползват клиповете, и снимките на сцената. */
function currentFiles () {
  const f = getFiles(), im = getImages(), out = {}
  for (const k of usedFiles()) if (f[k]) out[k] = f[k]
  for (const k of usedImages()) if (im[k]) out[k] = im[k]
  const vd = getVideos()
  for (const k of usedVideos()) if (vd[k]) out[k] = vd[k]
  return out
}

/* ---------- облак: качване на заден план ---------- */

let pushTimer = 0
let pushing = Promise.resolve()
function schedulePush (record) {
  if (!ui.cloud.user) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    const files = currentFiles()
    // по едно качване наведнъж, по ред
    pushing = pushing.then(() => cloud.pushEpisode(record, files)).catch(() => {})
  }, 2500)
}

/** Сваля епизод от облака в браузъра (настройки + звук). */
async function importRemote (id) {
  const { ep, blobs } = await cloud.pullEpisode(id)
  for (const k in blobs) await tx('files', 'readwrite', s => s.put(blobs[k].blob, `${id}:${k}`))
  await tx('episodes', 'readwrite', s => s.put({
    id, name: ep.name, updated: ep.updated, dur: ep.dur, settings: ep.settings, perf: ep.perf,
    files: Object.fromEntries(Object.entries(blobs).map(([k, b]) => [k, b.name]))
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
      const files = await blobsOf(ep)
      await (pushing = pushing.then(() => cloud.pushEpisode(ep, files)).catch(() => {}))
    }
  } catch { /* ui.cloud.error */ }
}

export async function saveEpisode () {
  const at = changes
  if (!ui.episode.id) ui.episode.id = newId()
  const id = ui.episode.id
  const f = currentFiles()
  const fileMeta = {}
  try {
    for (const k in f) {
      fileMeta[k] = f[k].name
      if (savedBlobs[k] !== f[k].blob) {
        await tx('files', 'readwrite', s => s.put(f[k].blob, `${id}:${k}`))
        savedBlobs[k] = f[k].blob
      }
    }
    // файлове, които вече не се ползват от никой клип
    for (const k of Object.keys(savedBlobs)) {
      if (f[k]) continue
      await tx('files', 'readwrite', s => s.delete(`${id}:${k}`))
      delete savedBlobs[k]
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
    ui.episode.saved = changes === at // ако нещо се е сменило междувременно — чака следващото запазване
    if (ui.episode.saved && readPending()?.id === id) localStorage.removeItem(PENDING)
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
  const pending = readPending() // преди flush — то го изтрива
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
    // промени, незапазени при затваряне на таба → върху записания епизод
    const rescue = pending && pending.id === id && pending.at > ep.updated ? pending : null
    suspend = true
    stop()
    clearAll()
    clearImages()
    clearVideos()
    for (const k in savedBlobs) delete savedBlobs[k]
    applySettings(rescue ? { ...rescue.settings, tracks: ep.settings?.tracks } : ep.settings)
    setEvents(rescue ? rescue.perf : ep.perf)
    resetLive()
    ui.episode = { id: ep.id, name: rescue?.name || ep.name, saved: !rescue }
    const blobs = await blobsOf(ep)
    for (const k in blobs) {
      if (isImage(blobs[k].blob)) registerImage(blobs[k].blob, blobs[k].name, k)
      else if ((S.media || []).some(m => m.kind === 'video' && m.file === k)) registerVideo(blobs[k].blob, blobs[k].name, k) // видео в кадъра (видео файл може да е и звук в пътечка)
      else registerFile(blobs[k].blob, blobs[k].name, k)
      savedBlobs[k] = blobs[k].blob
    }
    // стар епизод (по един файл на пътечка + отместване) → по един клип
    if (!ep.settings?.tracks) {
      for (const ch of CHANNELS) {
        if (!blobs[ch]) continue
        S.tracks[ch] = [{ id: newClipId(), file: ch, start: ep.settings?.mix?.[ch]?.offset || 0, in: 0, out: null, fin: 0, fout: 0 }]
        S.mix[ch].offset = 0
      }
    }
    // клиповете от резервното копие — само ако звукът им е тук
    if (rescue?.settings?.tracks && Object.values(rescue.settings.tracks).flat().every(c => blobs[c.file])) {
      for (const ch of CHANNELS) S.tracks[ch] = rescue.settings.tracks[ch] || []
    }
    syncUi()
    localStorage.setItem(LAST, id)
    if (rescue) setTimeout(saveEpisode, 100)
    return true
  } catch (e) {
    console.warn('openEpisode', e)
    return false
  } finally {
    setTimeout(() => { suspend = false }, 50)
  }
}

/** where: 'local' — само от браузъра; 'cloud' — само от облака; 'both' — навсякъде. */
export async function deleteEpisode (id, where = 'both') {
  if (where !== 'cloud') {
    const ep = await tx('episodes', 'readonly', s => s.get(id))
    await tx('episodes', 'readwrite', s => s.delete(id))
    await tx('files', 'readwrite', s => { for (const k of new Set([...Object.keys(ep?.files || {}), ...CHANNELS])) s.delete(`${id}:${k}`) })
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
    const files = await blobsOf(ep)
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
  // визията на куклите остава — и лицата на куклите от снимка с нея
  clearImages(lookImages([S.host, S.guest, ...S.more.map(m => m?.look)]))
  clearVideos()
  for (const k in savedBlobs) delete savedBlobs[k]
  const keep = { host: S.host, guest: S.guest, more: S.more, channel: S.channel, wall: S.wall, fmt: S.fmt, grain: S.grain, scan: S.scan }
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
  changes++
  ui.episode.saved = false
  if (ui.episode.id) writePending()
  clearTimeout(timer)
  timer = setTimeout(saveEpisode, 1500)
}

export function startAutosave () {
  watch(S, schedule, { deep: true })
  watch(() => [ui.perfVer, ui.episode.name, ...CHANNELS.map(c => ui.ch[c].kind + ui.ch[c].name)], schedule) // клиповете са в S
}

/** При старт: отваря последния епизод. Връща false, ако няма такъв. */
export async function restoreLast () {
  const id = localStorage.getItem(LAST)
  if (id && await openEpisode(id)) return true
  return false
}

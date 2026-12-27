// Снимки и видео в кадъра: като фон или в ъгъл (S.media).
//
//   S.media = [{ id, file, kind: 'image'|'video', slot: 'bg'|'tl'|'tr'|'bl'|'br'|'c', size, opacity, frame, dim, show }]
//
// Снимките минават през photos.js (смаляват се); видеото се пази цяло.
// При монтаж видеото следва лентата (същото е и при изнасяне); на живо върви в цикъл. Звукът му е изключен.
import { S, ui } from './settings.js'
import { addImage, imageFor, isImage } from './photos.js'

const videos = {} // id → { blob, name, url, el }
let n = 0

export const getVideos = () => videos
export const isVideo = f => !!f && ((f.type || '').startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv)$/i.test(f.name || ''))
export const isMedia = f => isImage(f) || isVideo(f)

/** Записва видео (ново или от запазен епизод). */
export function registerVideo (blob, name = blob?.name || 'video', id) {
  const key = id || 'v' + Date.now().toString(36) + (n++).toString(36)
  if (videos[key]?.blob === blob) return key
  dropVideo(key)
  const url = URL.createObjectURL(blob)
  const el = document.createElement('video')
  el.muted = true; el.loop = true; el.playsInline = true; el.preload = 'auto'
  el.onloadeddata = () => { ui.imgVer++ }
  el.src = url
  videos[key] = { blob, name, url, el }
  return key
}

function dropVideo (key) {
  const v = videos[key]
  if (!v) return
  v.el.pause(); v.el.removeAttribute('src'); v.el.load?.()
  URL.revokeObjectURL(v.url)
  delete videos[key]
}

/** Добавя снимка или видео в кадъра. slot — bg | tl | tr | bl | br | c. Връща елемента или null. */
export async function addMedia (file, slot = 'bl') {
  const kind = isVideo(file) ? 'video' : isImage(file) ? 'image' : ''
  if (!kind) return null
  const fileId = kind === 'video' ? registerVideo(file, file.name) : await addImage(file)
  if (!fileId) return null
  const item = {
    id: 'm' + Date.now().toString(36) + (n++).toString(36), file: fileId, kind, slot,
    size: slot === 'bg' ? 1 : 0.3, opacity: 1, frame: slot !== 'bg', dim: slot === 'bg' ? 0.25 : 0, show: true
  }
  S.media.push(item)
  return item
}

export function removeMedia (id) {
  const i = S.media.findIndex(m => m.id === id)
  if (i >= 0) S.media.splice(i, 1)
  if (ui.elSel === 'media:' + id) ui.elSel = ''
}

/** Какво да се рисува: снимка или кадър от видеото (null — още се зарежда). */
export function mediaSource (m) {
  if (m.kind === 'video') {
    const v = videos[m.file]
    return v && v.el.readyState >= 2 ? v.el : null
  }
  return imageFor(m.file)
}

/**
 * Вика се на всеки кадър: видеото следва лентата (монтаж) или върви в цикъл (на живо).
 * src — изгледът в момента (какво е в кадъра).
 */
export function syncVideos (src, pos, playing, live) {
  const used = new Set((src.media || []).filter(m => m.kind === 'video' && m.show !== false).map(m => m.file))
  for (const [key, v] of Object.entries(videos)) {
    const el = v.el
    if (!used.has(key)) { if (!el.paused) el.pause(); continue }
    if (live) { if (el.paused) el.play().catch(() => {}); continue }
    const d = el.duration
    if (!(d > 0)) continue
    const want = pos % d
    if (playing) {
      if (el.paused) { el.currentTime = want; el.play().catch(() => {}) } else if (Math.abs(el.currentTime - want) > 0.3) el.currentTime = want
    } else {
      if (!el.paused) el.pause()
      if (Math.abs(el.currentTime - want) > 0.05) el.currentTime = want
    }
  }
}

/** Видеата, които се ползват в епизода. */
export const usedVideos = () => new Set(S.media.filter(m => m.kind === 'video').map(m => m.file))

/** Нов/отворен епизод. */
export function clearVideos () { for (const k of Object.keys(videos)) dropVideo(k) }

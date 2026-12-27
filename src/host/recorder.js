// Изнасяне на видео: canvas (30 fps) + смесеният звук → MediaRecorder → MP4 или WebM.
// 3-2-1, после: ако има файлове — лентата тръгва от началото и записът спира сам в края;
// ако има само микрофон/демо — записва, докато не натиснеш „Спри“.
import { S, ui, rt, isDemo } from './settings.js'
import { ensureCtx, getDest, hasFiles, stop as stopTransport, play, onEnded } from './mixer.js'
import { syncTo } from './performance.js'
import { getCanvas, getSize } from './renderer.js'
import { fmtDur } from './util.js'
import { t } from '@/i18n/index.js'

let rec = null
let chunks = []
let outBlob = null
let timer = 0
let cdTimer = 0
let hiddenDuring = false
let followsTransport = false

const MIME_ORDER = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm'
]
export const pickMime = () => MIME_ORDER.find(m => MediaRecorder.isTypeSupported(m)) || ''

export const canRecord = () => typeof window !== 'undefined' && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream

onEnded(() => { if (ui.recording && followsTransport && !ui.live.rec) setTimeout(stopRecording, 700) })

/** 3-2-1 и запис. Повторно натискане по време на броенето го отменя. */
export function startExport () {
  if (ui.mode === 'live') { rt.liveRec?.(); return } // на живо бутонът „Запис“ записва направо (live.js)
  if (ui.countdown) { clearInterval(cdTimer); ui.countdown = 0; return }
  if (ui.recording) { stopRecording(); return }
  if (!canRecord()) {
    ui.status = t('status.noRecorder')
    return
  }
  ensureCtx()
  stopTransport()
  syncTo(0)
  ui.countdown = 3
  cdTimer = setInterval(() => {
    ui.countdown--
    if (ui.countdown <= 0) { clearInterval(cdTimer); ui.countdown = 0; begin() }
  }, 800)
}

function begin () {
  const cv = getCanvas()
  const tracks = [...cv.captureStream(30).getVideoTracks()]
  if (!isDemo()) tracks.push(...getDest().stream.getAudioTracks())
  const stream = new MediaStream(tracks)
  const mime = pickMime()
  try {
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 } : {})
  } catch {
    rec = new MediaRecorder(stream)
  }
  ui.outExt = (rec.mimeType || mime).includes('mp4') ? 'mp4' : 'webm'
  chunks = []
  hiddenDuring = false
  rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
  rec.onstop = finish
  rec.start(500)

  followsTransport = hasFiles()
  rt.recStart = performance.now()
  ui.recTime = '0:00'
  ui.recording = true
  timer = setInterval(() => {
    const s = (performance.now() - rt.recStart) / 1000
    ui.recTime = fmtDur(s)
    ui.status = followsTransport
      ? t('status.recAuto', { t: fmtDur(s), total: fmtDur(ui.dur + 1.3) })
      : t('status.recManual', { t: fmtDur(s) })
  }, 250)

  if (followsTransport) setTimeout(() => { if (ui.recording) play() }, 600) // кратка тишина в началото
}

export function stopRecording () {
  if (!ui.recording || ui.live.rec) return
  ui.recording = false
  clearInterval(timer)
  if (rec && rec.state !== 'inactive') rec.stop()
  if (followsTransport) stopTransport()
}

function finish () {
  showOutput(new Blob(chunks, { type: (rec.mimeType || 'video/webm').split(';')[0] }), (performance.now() - rt.recStart) / 1000, isDemo(), hiddenDuring)
}

/** Готовото видео → прозорецът „Видеото е готово“ (изнасяне и запис на живо). */
export function showOutput (blob, secs, silent = false, hidden = false) {
  outBlob = blob
  ui.outExt = (blob.type || '').includes('mp4') ? 'mp4' : 'webm'
  if (ui.outUrl) URL.revokeObjectURL(ui.outUrl)
  ui.outUrl = URL.createObjectURL(outBlob)
  const { W, H } = getSize()
  ui.outInfo = `${ui.outExt.toUpperCase()} · ${fmtDur(secs)} · ${(outBlob.size / 1048576).toFixed(1)} MB · ${W}×${H}` +
    (S.fmt === 'v' ? ' (Shorts)' : '') + (silent ? ' · ' + t('export.silent') : '')
  ui.status = hidden ? t('status.hiddenTab') : ''
}

export function downloadName (ext) {
  const d = new Date(), p = n => String(n).padStart(2, '0')
  const base = (ui.episode.name || 'epizod').trim().replace(/[^\p{L}\p{N} _-]+/gu, '').replace(/\s+/g, '-').slice(0, 40) || 'epizod'
  return `${base}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.${ext}`
}

let dl = null
if (typeof window !== 'undefined' && typeof window.claude?.use === 'function') {
  window.claude.use('downloads').then(x => { dl = x }).catch(() => {})
}

/** Сваля файл. Като Claude артефакт браузърът не позволява обикновено сваляне — минава през платформата. */
export function saveBlobAs (url, name, blob) {
  if (dl && blob) {
    dl.save({ filename: name, data: blob }).catch(e => {
      if (e?.code !== 'declined') ui.status = t('status.dlFailed')
    })
    return
  }
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function saveVideo () {
  if (!outBlob) return
  saveBlobAs(ui.outUrl, downloadName(ui.outExt), outBlob)
}

export function closeOutput () {
  if (ui.outUrl) URL.revokeObjectURL(ui.outUrl)
  ui.outUrl = ''
  outBlob = null
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden && ui.recording) hiddenDuring = true })
}

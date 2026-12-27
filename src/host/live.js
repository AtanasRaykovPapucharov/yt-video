// Режим „На живо“: всяка кукла има свой микрофон, кадърът се записва направо във видео.
// Всичко, което сменяш по време на записа (изражения, елементи, фон), влиза във видеото.
// По желание гласът (по пътечка за всяка кукла) и действията остават в епизода — за монтаж после.
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, P, ui, rt, PUPPET_IDS, voiceOf, cast } from './settings.js'
import { ensureCtx, getDest, analyseNode, lipFrom, stop as stopTransport, seek, play, pause, addFiles, chName } from './mixer.js'
import { beginLiveTake, endLiveTake } from './performance.js'
import { getCanvas } from './renderer.js'
import { canRecord, pickMime, showOutput } from './recorder.js'
import * as C from './clips.js'
import { fmtDur } from './util.js'
import { t } from '@/i18n/index.js'

const SILENT = { rms: 0, ratio: 0, bass: 0 }
const mics = {}   // кукла → { stream, src, an, td, fd, gain, mon, rec, chunks, at }
let video = null  // MediaRecorder за кадъра + звука
let vChunks = []
let at = 0        // от къде на лентата на епизода започва записът
let acc = 0       // изминали ms преди последната пауза
let t0 = 0        // performance.now() при последното пускане
let timer = 0
let cdTimer = 0
let hidden = false
let musicOn = false
const saving = []

const elapsed = () => (acc + (ui.live.paused || !ui.live.rec ? 0 : performance.now() - t0)) / 1000
/** Часовникът на записа — секунди по лентата на епизода. */
export const liveClock = () => at + elapsed()

/** Анализ на гласа на куклата (за устните). */
export const liveVoice = id => (mics[id] ? analyseNode(mics[id]) : SILENT)
/** Сила на микрофона 0…1 (за индикатора). */
export const liveLevel = id => (mics[id] ? Math.min(1, analyseNode(mics[id]).rms * 6) : 0)

/* ---------- режим ---------- */

/** Сменя режима. На живо транспортът спира; при връщане към монтаж микрофоните се изключват. */
export function setMode (m) {
  if (m === ui.mode || ui.live.rec || ui.recording || ui.countdown) return
  stopTransport()
  if (ui.take) ui.take = false
  ui.mode = m
  P.mode = m
  if (m === 'build') for (const id of PUPPET_IDS) stopMic(id)
  else refreshDevices()
}

/** От пътечка в монтажа: „Запиши на живо“ → режим „На живо“ с микрофона на тази кукла. */
export async function goLive (voice) {
  const c = cast().find(x => x.voice === voice)
  setMode('live')
  if (c) {
    if (P.mics[c.id] === 'off') P.mics[c.id] = ''
    await startMic(c.id)
  }
}

/* ---------- микрофони ---------- */

export async function refreshDevices () {
  try {
    const list = await navigator.mediaDevices?.enumerateDevices?.()
    ui.live.devices = (list || []).filter(d => d.kind === 'audioinput' && d.deviceId)
      .map((d, i) => ({ id: d.deviceId, label: d.label || t('live.micN', { n: i + 1 }) }))
  } catch { ui.live.devices = [] }
}

async function getStream (dev) {
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  if (dev) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: dev } } }) } catch { /* устройството го няма — по подразбиране */ }
  }
  return navigator.mediaDevices.getUserMedia({ audio: base })
}

/** Включва микрофона на куклата (устройството е в P.mics[id]). */
export async function startMic (id) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no getUserMedia')
    const actx = ensureCtx()
    const dev = P.mics[id] && P.mics[id] !== 'off' ? P.mics[id] : ''
    const stream = await getStream(dev)
    stopMic(id)
    const src = actx.createMediaStreamSource(stream)
    const an = actx.createAnalyser()
    an.fftSize = 1024
    an.smoothingTimeConstant = 0.2
    const gain = actx.createGain(), mon = actx.createGain()
    src.connect(an)
    src.connect(gain)
    gain.connect(getDest())
    gain.connect(mon)
    mon.gain.value = P.liveMonitor ? 1 : 0
    mon.connect(actx.destination)
    mics[id] = { stream, src, an, gain, mon, td: new Float32Array(an.fftSize), fd: new Uint8Array(an.frequencyBinCount), rec: null, chunks: [], at: 0 }
    if (P.mics[id] === 'off') P.mics[id] = ''
    ui.live.on[id] = true
    refreshDevices()
    if (ui.live.rec) startMicRec(id)
    return true
  } catch {
    Notify.create({ message: t('note.noMic'), caption: t('note.noMicHint'), color: 'negative', position: 'top' })
    return false
  }
}

/** Изключва микрофона (ако записва — гласът му се пази до тук). */
export function stopMic (id) {
  const m = mics[id]
  if (!m) { ui.live.on[id] = false; return }
  if (m.rec && m.rec.state !== 'inactive') m.rec.stop()
  m.stream.getTracks().forEach(tr => tr.stop())
  try { m.src.disconnect(); m.gain.disconnect(); m.mon.disconnect() } catch { /* вече е изключен */ }
  delete mics[id]
  ui.live.on[id] = false
}

// махната кукла (3 или 4) — микрофонът ѝ се изключва
watch(() => cast().map(c => c.id).join(), () => {
  const ids = new Set(cast().map(c => c.id))
  for (const id of PUPPET_IDS) if (!ids.has(id) && mics[id]) stopMic(id)
})

export function setMonitor (on) {
  P.liveMonitor = !!on
  for (const id in mics) mics[id].mon.gain.value = on ? 1 : 0
}

/** Сменя устройството (ако микрофонът е включен — превключва веднага). */
export async function setDevice (id, dev) {
  P.mics[id] = dev
  if (dev === 'off') { stopMic(id); return }
  if (mics[id]) await startMic(id)
}

/** Калибриране на устните по микрофона: 4 секунди говор. */
export async function calibrateLive (id) {
  if (!mics[id]) return
  const v = voiceOf(id)
  ui.calibrating = v
  const vals = []
  await new Promise(resolve => {
    const iv = setInterval(() => vals.push(analyseNode(mics[id] || {}).rms || 0), 25)
    setTimeout(() => { clearInterval(iv); resolve() }, 4000)
  })
  ui.calibrating = ''
  const res = lipFrom(vals)
  if (!res) { Notify.create({ message: t('note.calFail'), caption: t('note.calFailMic'), color: 'grey-9', position: 'top' }); return }
  Object.assign(S.lip[v], res)
  Notify.create({ message: t('note.calOk', { track: chName(v) }), caption: t('note.calOkCaption', res), color: 'positive', textColor: 'dark', position: 'top' })
}

/* ---------- запис ---------- */

const audioMime = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(m => window.MediaRecorder?.isTypeSupported?.(m)) || ''

function startMicRec (id) {
  const m = mics[id]
  if (!m || !P.liveKeep || !ui.live.keep) return
  try {
    const mime = audioMime()
    m.rec = new MediaRecorder(m.stream, mime ? { mimeType: mime } : {})
  } catch { m.rec = null; return }
  m.chunks = []
  m.at = +liveClock().toFixed(2)
  const rec = m.rec, chunks = m.chunks, start = m.at
  rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
  saving.push(new Promise(resolve => {
    rec.onstop = async () => {
      try {
        if (chunks.length) {
          const type = (rec.mimeType || 'audio/webm').split(';')[0]
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
          const who = cast().find(c => c.id === id)
          const label = id === 'host' ? t('track.hostCap') : who?.name || (id === 'guest' ? t('track.guestCap') : chName(voiceOf(id)))
          const name = `${t('live.take')} · ${label} · ${fmtDur(start)}.${ext}`
          await addFiles(voiceOf(id), [new File([new Blob(chunks, { type })], name, { type })], start, { autoCalibrate: false })
        }
      } finally { resolve() }
    }
  }))
  if (ui.live.paused) { rec.start(500); rec.pause() } else rec.start(500)
}

/** Бутонът „Запис“ на живо: 3-2-1 → запис; по време на запис — спри. */
export function toggleLiveRec () {
  if (ui.countdown) { clearInterval(cdTimer); ui.countdown = 0; return }
  if (ui.live.rec) { stopLive(); return }
  if (!canRecord()) { ui.status = t('status.noRecorder'); return }
  const go = () => {
    ensureCtx()
    stopTransport()
    ui.countdown = 3
    cdTimer = setInterval(() => {
      ui.countdown--
      if (ui.countdown <= 0) { clearInterval(cdTimer); ui.countdown = 0; beginLive() }
    }, 800)
  }
  // без микрофон не става: включваме този на водещия
  if (!Object.keys(mics).length) {
    startMic('host').then(ok => { if (ok) go() })
    return
  }
  go()
}

function beginLive () {
  // гласът се добавя след последния глас в епизода (или от началото, ако е празен)
  const voiceEnd = Math.max(0, ...PUPPET_IDS.map(id => C.trackEnd(voiceOf(id))))
  at = voiceEnd > 0 ? Math.ceil((voiceEnd + 0.5) * 10) / 10 : 0
  acc = 0
  t0 = performance.now()
  hidden = false
  ui.live.keep = !!P.liveKeep
  ui.live.paused = false

  const tracks = [...getCanvas().captureStream(30).getVideoTracks(), ...getDest().stream.getAudioTracks()]
  const mime = pickMime()
  try {
    video = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 } : {})
  } catch {
    video = new MediaRecorder(new MediaStream(tracks))
  }
  vChunks = []
  video.ondataavailable = e => { if (e.data?.size) vChunks.push(e.data) }
  const vr = video, chunks = vChunks
  video.onstop = () => {
    showOutput(new Blob(chunks, { type: (vr.mimeType || 'video/webm').split(';')[0] }), elapsedAtStop, false, hidden)
  }
  video.start(500)

  ui.live.rec = true
  ui.recording = true
  rt.recStart = performance.now()
  ui.recTime = '0:00'
  if (ui.live.keep) beginLiveTake(liveClock)
  for (const id in mics) startMicRec(id)
  // музиката от пътечката свири под теб — точно както ще е в епизода
  musicOn = P.liveMusic && S.tracks.music.length > 0 && at < C.trackEnd('music') - 0.3
  if (musicOn) { seek(at); play() }
  timer = setInterval(() => {
    ui.recTime = fmtDur(elapsed())
    ui.status = ui.live.paused ? t('live.pausedStatus', { t: ui.recTime }) : t('live.recStatus', { t: ui.recTime })
  }, 250)
}

let elapsedAtStop = 0

export function pauseLive () {
  if (!ui.live.rec) return
  if (ui.live.paused) {
    t0 = performance.now()
    ui.live.paused = false
    video?.state === 'paused' && video.resume()
    for (const id in mics) if (mics[id].rec?.state === 'paused') mics[id].rec.resume()
    if (musicOn) { seek(liveClock()); play() }
  } else {
    acc += performance.now() - t0
    ui.live.paused = true
    video?.state === 'recording' && video.pause()
    for (const id in mics) if (mics[id].rec?.state === 'recording') mics[id].rec.pause()
    if (musicOn) pause()
  }
}

export async function stopLive () {
  if (!ui.live.rec) return
  elapsedAtStop = elapsed()
  if (!ui.live.paused) acc += performance.now() - t0
  ui.live.paused = true // часовникът спира тук
  const keep = ui.live.keep
  endLiveTake(keep)
  ui.live.rec = false
  ui.live.paused = false
  ui.recording = false
  clearInterval(timer)
  ui.status = ''
  if (musicOn) stopTransport()
  if (video && video.state !== 'inactive') video.stop()
  for (const id in mics) { const r = mics[id].rec; if (r && r.state !== 'inactive') r.stop(); mics[id].rec = null }
  const pending = saving.splice(0)
  if (!keep || !pending.length) return
  await Promise.all(pending)
  Notify.create({ message: t('live.saved'), caption: t('live.savedCap'), color: 'grey-9', position: 'top', timeout: 6000 })
}

rt.liveRec = toggleLiveRec
rt.livePause = pauseLive

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden && ui.live.rec) hidden = true })
}

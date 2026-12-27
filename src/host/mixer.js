// Пулт: три пътечки с клипове + обща лента за време (transport).
//
//   клип (свой <audio>) ─> сила на клипа (краища, плавни преходи) ─┬─> анализатор на пътечката (устни, ритъм)
//                                                                  └─> сила на пътечката ─┬─> поток за видеото (dest)
//                                                                                         └─> монитор ─> тонколони
//   микрофон ─> анализатор + сила на пътечката (монитор = 0, иначе ехо)
//
// Клиповете (къде са, кой откъс) са в S.tracks — виж clips.js. Тук е звукът.
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, ui, emptyCh, CHANNELS, VOICES } from './settings.js'
import { clamp, fmtDur } from './util.js'
import { t } from '@/i18n/index.js'
import * as C from './clips.js'
import { checkpoint } from './history.js'

export { CHANNELS }
export const chName = id => t('track.' + id)

let actx = null
let dest = null
const ch = {}            // пътечка → { an, gain, monitor, td, fd, micStream, micSrc }
const files = {}         // id на файл → { blob, name, url }
const waves = {}         // id на файл → { peaks, pps, frames, fps, max }
const voices = new Map() // id на клип → { el, src, g, file, ch, timers }
const ready = {}         // id на файл → Promise<дължина | 0>
const waveReady = {}     // id на файл → Promise<void>
let nf = 0

export function ensureCtx () {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)()
    dest = actx.createMediaStreamDestination()
    for (const id of CHANNELS) {
      const an = actx.createAnalyser()
      an.fftSize = 1024
      an.smoothingTimeConstant = 0.2
      const gain = actx.createGain()
      const monitor = actx.createGain()
      gain.connect(dest)
      gain.connect(monitor)
      monitor.connect(actx.destination)
      ch[id] = { an, gain, monitor, td: new Float32Array(an.fftSize), fd: new Uint8Array(an.frequencyBinCount) }
    }
  }
  if (actx.state === 'suspended') actx.resume()
  return actx
}

export const getDest = () => dest
/** id на файл → { blob, name } — за запазване в епизода */
export const getFiles = () => files
export const getWave = file => waves[file]

/* ---------- анализ ---------- */

const SILENT = { rms: 0, ratio: 0, bass: 0 }

/** rms — сила; ratio — дял на високите (широка/тясна уста); bass — бас 40–160 Hz (ритъм). */
export function analyse (id) {
  if (!actx || ui.ch[id].kind === 'none') return SILENT
  return analyseNode(ch[id])
}

/** Анализ на звук: c — { an, td, fd } (пътечка или микрофон на живо). */
export function analyseNode (c) {
  if (!actx) return SILENT
  c.an.getFloatTimeDomainData(c.td)
  let s = 0
  for (let i = 0; i < c.td.length; i++) s += c.td[i] * c.td[i]
  c.an.getByteFrequencyData(c.fd)
  const bin = actx.sampleRate / c.an.fftSize
  let lo = 0, hi = 0, bs = 0, nl = 0, nh = 0, nb = 0
  for (let i = 1; i < c.fd.length; i++) {
    const f = i * bin, v = c.fd[i]
    if (f > 40 && f < 160) { bs += v; nb++ }
    if (f > 80 && f < 600) { lo += v; nl++ } else if (f > 2000 && f < 6000) { hi += v; nh++ }
  }
  lo /= nl || 1; hi /= nh || 1
  return { rms: Math.sqrt(s / c.td.length), ratio: hi / (lo + hi + 1), bass: bs / (nb || 1) / 255 }
}

/** Сила на пътечките + приглушаване на музиката. Вика се на всеки кадър. */
let duck = 1
export function applyMix (speaking) {
  if (!actx) return
  const target = S.duck && speaking ? 0.3 : 1
  duck += (target - duck) * (target < duck ? 0.25 : 0.04) // бързо надолу, бавно нагоре
  const v = id => (S.mix[id].mute ? 0 : S.mix[id].vol)
  ch.music.gain.gain.value = v('music') * duck
  // на живо гласовете идват от микрофоните — клиповете в пътечките мълчат
  for (const id of VOICES) ch[id].gain.gain.value = ui.mode === 'live' ? 0 : v(id)
}

/* ---------- файлове ---------- */

async function buildWave (file, blob) {
  try {
    const buf = await actx.decodeAudioData(await blob.arrayBuffer())
    const data = buf.getChannelData(0), sr = buf.sampleRate, dur = buf.duration
    // върхове: до 200 в секунда (за близък изглед), но не повече от ~400 000 за дълъг файл
    const pps = clamp(Math.floor(400000 / Math.max(1, dur)), 10, 200)
    const per = sr / pps, np = Math.ceil(data.length / per), peaks = new Float32Array(np)
    const stride = Math.max(1, Math.floor(per / 64))
    let max = 0.01
    for (let i = 0; i < np; i++) {
      let m = 0
      for (let j = Math.floor(i * per), e = Math.min(data.length, Math.floor((i + 1) * per)); j < e; j += stride) { const v = Math.abs(data[j]); if (v > m) m = v }
      peaks[i] = m
      if (m > max) max = m
    }
    const fl = 1024, frames = new Float32Array(Math.floor(data.length / fl))
    for (let i = 0; i < frames.length; i++) {
      let q = 0
      for (let j = i * fl, e = j + fl; j < e; j += 2) q += data[j] * data[j]
      frames[i] = Math.sqrt(q / (fl / 2))
    }
    waves[file] = { peaks, pps, frames, fps: sr / fl, max }
    setDur(file, dur)
    ui.waveVer++
    return true
  } catch {
    return false
  }
}

const resolvers = {}
function setDur (file, d) {
  if (!(d > 0) || !isFinite(d)) return
  if (!C.fileDur[file]) {
    C.fileDur[file] = d
    // клипове, заредени преди да знаем дължината (стар епизод)
    for (const id of CHANNELS) for (const c of S.tracks[id]) if (c.file === file && c.out == null) c.out = Math.round(d * 1000) / 1000
  }
  resolvers[file]?.(C.fileDur[file])
}

/**
 * Записва файл (без клип). id — при отваряне на запазен епизод; иначе нов.
 * Дължината идва от метаданните (бързо) или от декодирането (за вълновата форма).
 */
export function registerFile (blob, name = blob?.name || 'audio', id, track) {
  ensureCtx()
  const file = id || 'f' + Date.now().toString(36) + (nf++).toString(36)
  if (files[file]?.blob === blob) return file
  if (files[file]) URL.revokeObjectURL(files[file].url)
  files[file] = { blob, name, url: URL.createObjectURL(blob) }
  delete waves[file]
  delete C.fileDur[file]
  ready[file] = new Promise(res => { resolvers[file] = res })
  let failed = 0, gaveUp = false
  const giveUp = () => {
    if (gaveUp) return
    gaveUp = true
    resolvers[file]?.(0)
    if (C.usedFiles().has(file)) {
      Notify.create({ message: t('note.cantPlay', { track: chName(track || 'narr'), name }), caption: t('note.tryMp3'), color: 'negative', position: 'top' })
      C.dropFile(file)
    }
  }
  const fail = () => { if (++failed >= 2) giveUp() }
  const probe = new Audio()
  probe.preload = 'metadata'
  probe.onloadedmetadata = () => setDur(file, probe.duration)
  probe.onerror = fail
  probe.src = files[file].url
  waveReady[file] = buildWave(file, blob).then(ok => {
    if (ok) return
    fail()
    // декодирането не стана; ако и метаданните не дойдат скоро — няма да дойдат (иначе добавянето би чакало вечно)
    setTimeout(() => { if (!C.fileDur[file]) giveUp() }, 4000)
  })
  return file
}

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|mov|weba)$/i
export const isAudioFile = f => !!f && ((f.type || '').startsWith('audio/') || (f.type || '').startsWith('video/') || AUDIO_EXT.test(f.name || ''))

function stopMic (id) {
  const c = ch[id]
  if (c?.micStream) {
    c.micStream.getTracks().forEach(tr => tr.stop())
    c.micSrc.disconnect()
    c.micStream = null
    c.micSrc = null
  }
  if (ui.ch[id].kind === 'mic') { ui.ch[id] = emptyCh(); if (c) c.monitor.gain.value = 1 }
}

/**
 * Добавя файлове в пътечката, един след друг.
 * at — от къде на лентата (по подразбиране — след последния клип). Връща новите клипове.
 * Гласът калибрира устните сам (autoCalibrate).
 */
export async function addFiles (id, list, at, { autoCalibrate = true } = {}) {
  const ok = [...(list || [])].filter(f => {
    if (isAudioFile(f) || (f instanceof Blob && !f.name)) return true
    Notify.create({ message: t('note.notAudio', { name: f?.name || '?' }), caption: t('note.tryFormats'), color: 'grey-9', position: 'top' })
    return false
  })
  if (!ok.length) return []
  ensureCtx()
  stopMic(id)
  const reg = ok.map(f => registerFile(f, f.name || 'audio', undefined, id))
  const durs = await Promise.all(reg.map(f => ready[f]))
  // файл, който браузърът не може да прочете (повреден или непознат формат) — казваме го, не мълчим
  durs.forEach((d, i) => {
    if (d) return
    Notify.create({ message: t('note.cantPlay', { track: chName(id), name: ok[i].name || 'audio' }), caption: t('note.tryMp3'), color: 'negative', position: 'top' })
  })
  if (!durs.some(Boolean)) return []
  checkpoint()
  let pos = at
  const made = []
  reg.forEach((file, i) => {
    if (!durs[i]) return
    const c = C.addClip(id, file, durs[i], pos)
    pos = C.end(c)
    made.push(c)
  })
  if (made.length === 1) ui.sel = made[0].id
  syncUi()
  if (autoCalibrate && id !== 'music') Promise.all(reg.map(f => waveReady[f])).then(() => calibrate(id, true))
  return made
}

/** Пътечката става точно този файл (бърз клип за телефон). */
export async function loadFile (id, f, name, autoCalibrate = true) {
  if (!f) return []
  if (name && f instanceof Blob && !f.name) f = new File([f], name, { type: f.type })
  if (!isAudioFile(f) && f.name) return addFiles(id, [f]) // показва грешката
  clearChannel(id)
  return addFiles(id, [f], 0, { autoCalibrate })
}

export async function useMic (id) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no getUserMedia')
    ensureCtx()
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    stop()
    stopMic(id)
    if (S.tracks[id].length) { checkpoint(); S.tracks[id] = [] }
    const c = ch[id]
    c.micStream = s
    c.micSrc = actx.createMediaStreamSource(s)
    c.micSrc.connect(c.an)
    c.micSrc.connect(c.gain)
    c.monitor.gain.value = 0
    ui.ch[id] = { kind: 'mic', name: 'mic', dur: 0, clips: 0 }
    recalcDuration()
    Notify.create({ message: t('note.micOn', { track: chName(id) }), caption: t('note.micOnHint'), color: 'grey-9', position: 'top' })
  } catch {
    Notify.create({ message: t('note.noMic'), caption: t('note.noMicHint'), color: 'negative', position: 'top' })
  }
}

/** Изчиства пътечката (може да се отмени). */
export function clearChannel (id) {
  if (actx) stopMic(id)
  if (S.tracks[id].length) { checkpoint(); S.tracks[id] = [] }
  syncUi()
}

/** Нов/отворен епизод: всичко се изхвърля (без история). */
export function clearAll () {
  stop()
  for (const id of CHANNELS) { if (actx) stopMic(id); S.tracks[id] = [] }
  for (const cid of [...voices.keys()]) dropVoice(cid)
  for (const f of Object.keys(files)) { URL.revokeObjectURL(files[f].url); delete files[f]; delete waves[f]; delete C.fileDur[f] }
  ui.sel = ''
  syncUi()
}

/** Обобщение за интерфейса: вид на пътечката, имена на файловете, край. */
export function syncUi () {
  for (const id of CHANNELS) {
    if (ui.ch[id].kind === 'mic') continue
    const list = S.tracks[id].filter(c => files[c.file])
    if (!list.length) { if (ui.ch[id].kind !== 'none') ui.ch[id] = emptyCh(); continue }
    const name = [...new Set(list.map(c => files[c.file].name))].join(', ')
    const dur = C.trackEnd(id)
    const cur = ui.ch[id]
    if (cur.kind !== 'file' || cur.name !== name || cur.dur !== dur || cur.clips !== list.length) ui.ch[id] = { kind: 'file', name, dur, clips: list.length }
  }
  recalcDuration()
}

/* ---------- калибриране на устните ---------- */

export function lipFrom (vals) {
  const a = Float32Array.from(vals).sort()
  if (a.length < 20) return null
  const q = p => a[Math.min(a.length - 1, Math.floor(a.length * p))]
  const noise = q(0.15), loud = q(0.92)
  const gate = clamp(noise * 1.8 + 0.002, 0.002, 0.08)
  if (loud <= gate * 1.5) return null
  return { gate: +gate.toFixed(3), gain: +clamp(0.95 / ((loud - gate) * 7), 0.4, 3).toFixed(2) }
}

/** Нагласява праг и чувствителност според самия глас. */
export async function calibrate (id, quiet = false) {
  if (!S.lip[id]) return
  const kind = ui.ch[id].kind
  let res = null
  if (kind === 'file') {
    // кадрите на всички клипове от пътечката (само изрязаните откъси)
    const vals = []
    let missing = false
    for (const c of S.tracks[id]) {
      const w = waves[c.file]
      if (!w) { missing = true; continue }
      for (let i = Math.floor(c.in * w.fps), e = Math.min(w.frames.length, Math.ceil((c.out ?? 0) * w.fps)); i < e; i++) vals.push(w.frames[i])
    }
    if (!vals.length && missing) { Notify.create({ message: t('note.waitLoad'), color: 'grey-9', position: 'top' }); return }
    res = lipFrom(vals)
  } else if (kind === 'mic') {
    ui.calibrating = id
    const vals = []
    await new Promise(resolve => {
      const iv = setInterval(() => vals.push(analyse(id).rms), 25)
      setTimeout(() => { clearInterval(iv); resolve() }, 4000)
    })
    ui.calibrating = ''
    res = lipFrom(vals)
  }
  if (!res) {
    if (quiet) return
    Notify.create({ message: t('note.calFail'), caption: kind === 'mic' ? t('note.calFailMic') : t('note.calFailFile'), color: 'grey-9', position: 'top' })
    return
  }
  Object.assign(S.lip[id], res)
  if (!quiet) Notify.create({ message: t('note.calOk', { track: chName(id) }), caption: t('note.calOkCaption', { gate: res.gate, gain: res.gain }), color: 'positive', textColor: 'dark', position: 'top' })
}

/* ---------- обща лента ---------- */

let playing = false
let pos0 = 0 // позиция при последното пускане/пауза
let t0 = 0   // actx.currentTime при пускане
const endHandlers = new Set()
const stateHandlers = new Set()

export const hasFiles = () => CHANNELS.some(id => ui.ch[id].kind === 'file')
export const isPlaying = () => playing
export const position = () => (playing ? pos0 + actx.currentTime - t0 : pos0)

export function recalcDuration () {
  ui.dur = C.totalEnd()
  if (!playing && pos0 > ui.dur) { pos0 = ui.dur; ui.pos = pos0 }
}

// клиповете се промениха → дължини, имена; ако свири — пренареди (след кратка пауза, не на всяко помръдване)
let resched = 0
watch(() => S.tracks, () => {
  syncUi()
  if (!playing) return
  clearTimeout(resched)
  resched = setTimeout(() => { if (playing) { const p = position(); pause(); pos0 = p; play() } }, 120)
}, { deep: true })

/* ---------- гласове на клиповете ---------- */

function voice (c, id) {
  let v = voices.get(c.id)
  if (v && v.file !== c.file) { dropVoice(c.id); v = null }
  if (!v) {
    const el = new Audio()
    el.preload = 'auto'
    el.src = files[c.file].url
    const src = actx.createMediaElementSource(el)
    const g = actx.createGain()
    g.gain.value = 0
    src.connect(g)
    v = { el, src, g, file: c.file, ch: '', timers: [] }
    voices.set(c.id, v)
  }
  if (v.ch !== id) {
    v.g.disconnect()
    v.g.connect(ch[id].an)
    v.g.connect(ch[id].gain)
    v.ch = id
  }
  return v
}

function dropVoice (cid) {
  const v = voices.get(cid)
  if (!v) return
  v.timers.forEach(clearTimeout)
  v.el.pause()
  v.el.removeAttribute('src')
  v.src.disconnect()
  v.g.disconnect()
  voices.delete(cid)
}

/**
 * Силата на клипа във времето на звуковата карта: 0 извън клипа, плавно начало/край.
 * Така клипът спира точно където е отрязан, дори таймерът да закъснее.
 */
function envelope (param, c, f, p, T0) {
  const L = C.len(c), x0 = p - c.start
  const at = x => T0 + (x - x0)
  param.cancelScheduledValues(0)
  param.setValueAtTime(C.gainAt(c, f, x0), T0)
  if (x0 < 0) param.setValueAtTime(f.fin > 0 ? 0 : 1, at(0))
  if (f.fin > 0 && f.fin > x0) param.linearRampToValueAtTime(1, at(f.fin))
  if (f.fout > 0) {
    if (L - f.fout > x0) param.setValueAtTime(1, at(L - f.fout))
    param.linearRampToValueAtTime(0, at(L))
  }
  param.setValueAtTime(0, at(L))
}

/** Пуска всеки клип в неговия момент от позиция p. */
function schedule (p) {
  const T0 = actx.currentTime
  const live = new Set()
  for (const id of CHANNELS) {
    if (ui.ch[id].kind === 'mic') continue
    const fd = C.fades(id)
    for (const c of S.tracks[id]) {
      if (!files[c.file] || c.out == null) continue
      live.add(c.id)
      const e = C.end(c)
      if (e <= p + 0.01) continue
      const v = voice(c, id)
      v.timers.forEach(clearTimeout)
      v.timers = []
      const delay = Math.max(0, c.start - p)
      try { v.el.currentTime = c.in + Math.max(0, p - c.start) } catch { /* още няма метаданни */ }
      envelope(v.g.gain, c, fd.get(c.id), p, T0)
      const go = () => { if (playing) v.el.play().catch(() => {}) }
      if (delay < 0.02) go(); else v.timers.push(setTimeout(go, delay * 1000))
      v.timers.push(setTimeout(() => v.el.pause(), (e - p) * 1000 + 80))
    }
  }
  for (const cid of [...voices.keys()]) if (!live.has(cid)) dropVoice(cid)
}

const emit = () => stateHandlers.forEach(f => f(playing))

export function play () {
  if (!hasFiles() || playing) return
  ensureCtx()
  if (pos0 >= ui.dur - 0.05) pos0 = 0
  playing = true
  schedule(pos0)
  t0 = actx.currentTime
  ui.playing = true
  emit()
}

export function pause () {
  if (!playing) return
  pos0 = position()
  playing = false
  ui.playing = false
  for (const v of voices.values()) {
    v.timers.forEach(clearTimeout)
    v.timers = []
    v.el.pause()
    v.g.gain.cancelScheduledValues(0)
    v.g.gain.value = 0
  }
  emit()
}

export function stop () {
  pause()
  pos0 = 0
  ui.pos = 0
}

export function seek (p) {
  const was = playing
  pause()
  pos0 = clamp(p, 0, ui.dur)
  ui.pos = pos0
  if (was) play()
}

export const togglePlay = () => (playing ? pause() : play())

/** fn() — когато лентата стигне края. Връща функция за отписване. */
export function onEnded (fn) { endHandlers.add(fn); return () => endHandlers.delete(fn) }
/** fn(playing) — при пускане/спиране. */
export function onPlayState (fn) { stateHandlers.add(fn); return () => stateHandlers.delete(fn) }

/** Позиция за интерфейса (~15 пъти в секунда) и край на лентата. Плавната черта на лентата чете position() сама. */
function tickTransport () {
  if (!actx) return
  const p = position()
  ui.pos = Math.min(p, ui.dur)
  if (playing && p >= ui.dur + 0.05) {
    pause()
    pos0 = 0
    ui.pos = 0
    endHandlers.forEach(f => f())
  }
}
setInterval(tickTransport, 66)

export { fmtDur }

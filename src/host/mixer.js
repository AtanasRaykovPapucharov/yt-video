// Пулт с три пътечки + обща лента за време (transport).
//
//   файл/микрофон ─┬─> анализатор (устни, ритъм)       — преди силата, за да не зависи от нея
//                  └─> сила ─┬─> поток за видеото (dest)
//                            └─> монитор ─> тонколони  (за микрофон монитор = 0, иначе ехо)
import { watch } from 'vue'
import { Notify } from 'quasar'
import { S, ui, emptyCh } from './settings.js'
import { clamp, fmtDur } from './util.js'

export const CHANNELS = ['music', 'narr', 'intv']
export const CHANNEL_NAMES = { music: 'Музика', narr: 'Разказ', intv: 'Интервю' }

let actx = null
let dest = null
const ch = {}     // id → { el, elSrc, micStream, micSrc, an, td, fd, gain, monitor, timer }
const files = {}  // id → { blob, name } — за запазване в епизода
const waves = {}  // id → { peaks: Float32Array, frames: Float32Array (rms на ~23 ms) }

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
      ch[id] = { an, gain, monitor, td: new Float32Array(an.fftSize), fd: new Uint8Array(an.frequencyBinCount), timer: 0 }
    }
  }
  if (actx.state === 'suspended') actx.resume()
  return actx
}

export const getDest = () => dest
export const getFiles = () => files
export const getWave = id => waves[id]

/* ---------- анализ ---------- */

const SILENT = { rms: 0, ratio: 0, bass: 0 }

/** rms — сила; ratio — дял на високите (широка/тясна уста); bass — бас 40–160 Hz (ритъм). */
export function analyse (id) {
  if (!actx || ui.ch[id].kind === 'none') return SILENT
  const c = ch[id]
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
  ch.narr.gain.gain.value = v('narr')
  ch.intv.gain.gain.value = v('intv')
}

/* ---------- вълнова форма ---------- */

async function buildWave (id, blob, autoCalibrate) {
  try {
    const buf = await actx.decodeAudioData(await blob.arrayBuffer())
    const data = buf.getChannelData(0), n = 1600, step = Math.max(1, Math.floor(data.length / n))
    const peaks = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let m = 0
      for (let j = i * step, e = Math.min(data.length, j + step); j < e; j += 4) { const a = Math.abs(data[j]); if (a > m) m = a }
      peaks[i] = m
    }
    const fl = 1024, frames = new Float32Array(Math.floor(data.length / fl))
    for (let i = 0; i < frames.length; i++) {
      let s = 0
      for (let j = i * fl, e = j + fl; j < e; j += 2) s += data[j] * data[j]
      frames[i] = Math.sqrt(s / (fl / 2))
    }
    waves[id] = { peaks, frames }
    if (!ui.ch[id].dur) ui.ch[id].dur = buf.duration
    recalcDuration()
    ui.waveVer++
    if (id !== 'music' && autoCalibrate) calibrate(id, true) // устните се нагласят сами
  } catch {
    delete waves[id]
  }
}

/* ---------- източници ---------- */

function stopMic (id) {
  const c = ch[id]
  if (!c?.micStream) return
  c.micStream.getTracks().forEach(tr => tr.stop())
  c.micSrc.disconnect()
  c.micStream = null
  c.micSrc = null
}

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|mov|weba)$/i
export const isAudioFile = f => !!f && ((f.type || '').startsWith('audio/') || (f.type || '').startsWith('video/') || AUDIO_EXT.test(f.name || ''))

/**
 * Зарежда файл (или Blob от запазен епизод) в пътечка.
 * autoCalibrate — устните на гласа се нагласят сами (не и при отваряне на запазен епизод).
 */
export function loadFile (id, f, name = f?.name || 'запис', autoCalibrate = true) {
  if (!f) return
  if (!isAudioFile(f) && !(f instanceof Blob && !f.name)) {
    Notify.create({ message: `„${name}“ не е звуков файл`, caption: 'Пробвай MP3, M4A, WAV или OGG.', color: 'grey-9', position: 'top' })
    return
  }
  ensureCtx()
  stop()
  stopMic(id)
  const c = ch[id]
  if (!c.el) {
    c.el = new Audio()
    c.el.preload = 'auto'
    c.elSrc = actx.createMediaElementSource(c.el)
    c.elSrc.connect(c.an)
    c.elSrc.connect(c.gain)
    c.el.addEventListener('error', () => {
      if (ui.ch[id].kind !== 'file' || !c.el.getAttribute('src')) return
      Notify.create({ message: `${CHANNEL_NAMES[id]}: браузърът не може да пусне „${ui.ch[id].name}“`, caption: 'Пробвай MP3 или WAV.', color: 'negative', position: 'top' })
      clearChannel(id)
    })
  }
  if (c.el.src) URL.revokeObjectURL(c.el.src)
  c.monitor.gain.value = 1
  c.el.onloadedmetadata = () => {
    if (isFinite(c.el.duration)) ui.ch[id].dur = c.el.duration
    recalcDuration()
  }
  c.el.src = URL.createObjectURL(f)
  files[id] = { blob: f, name }
  delete waves[id]
  ui.ch[id] = { kind: 'file', name, dur: 0 }
  ui.waveVer++
  buildWave(id, f, autoCalibrate)
}

export async function useMic (id) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no getUserMedia')
    ensureCtx()
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    stop()
    stopMic(id)
    const c = ch[id]
    if (c.el) c.el.pause()
    c.micStream = s
    c.micSrc = actx.createMediaStreamSource(s)
    c.micSrc.connect(c.an)
    c.micSrc.connect(c.gain)
    c.monitor.gain.value = 0
    delete files[id]
    delete waves[id]
    ui.ch[id] = { kind: 'mic', name: 'Микрофон на живо', dur: 0 }
    ui.waveVer++
    recalcDuration()
    Notify.create({ message: `${CHANNEL_NAMES[id]}: микрофонът е включен`, caption: 'Натисни „Калибрирай“ и говори 4 секунди.', color: 'grey-9', position: 'top' })
  } catch {
    Notify.create({ message: 'Няма достъп до микрофона', caption: 'Разреши го от иконата в адресната лента (нужни са https или localhost).', color: 'negative', position: 'top' })
  }
}

export function clearChannel (id) {
  delete files[id]
  delete waves[id]
  if (!actx) { ui.ch[id] = emptyCh(); ui.waveVer++; return }
  stop()
  stopMic(id)
  const c = ch[id]
  if (c.el) { c.el.pause(); if (c.el.src) URL.revokeObjectURL(c.el.src); c.el.removeAttribute('src'); c.el.load() }
  ui.ch[id] = emptyCh()
  ui.waveVer++
  recalcDuration()
}

export function clearAll () { for (const id of CHANNELS) clearChannel(id) }

/* ---------- калибриране на устните ---------- */

function lipFrom (vals) {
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
    const w = waves[id]
    if (!w) { Notify.create({ message: 'Изчакай звукът да се зареди', color: 'grey-9', position: 'top' }); return }
    res = lipFrom(w.frames)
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
    Notify.create({ message: 'Не стигна глас за калибриране', caption: kind === 'mic' ? 'Говори по-високо 4 секунди.' : 'Записът е твърде тих или празен.', color: 'grey-9', position: 'top' })
    return
  }
  Object.assign(S.lip[id], res)
  if (!quiet) Notify.create({ message: `${CHANNEL_NAMES[id]}: устните са нагласени`, caption: `праг ${res.gate}, чувствителност ${res.gain}`, color: 'positive', textColor: 'dark', position: 'top' })
}

/* ---------- обща лента ---------- */

let playing = false
let pos0 = 0 // позиция при последното пускане/пауза
let t0 = 0   // actx.currentTime при пускане
const endHandlers = new Set()
const stateHandlers = new Set()

const fileIds = () => CHANNELS.filter(id => ui.ch[id].kind === 'file')
export const hasFiles = () => fileIds().length > 0
export const isPlaying = () => playing
export const position = () => (playing ? pos0 + actx.currentTime - t0 : pos0)

export function recalcDuration () {
  ui.dur = Math.max(0, ...fileIds().map(id => S.mix[id].offset + (ui.ch[id].dur || 0)))
}
watch(() => CHANNELS.map(id => S.mix[id].offset), () => {
  recalcDuration()
  if (playing) { const p = position(); pause(); pos0 = p; play() } // пренареди по време на пускане
})

function startAt (id, p) {
  const c = ch[id], local = p - S.mix[id].offset
  if (local >= (ui.ch[id].dur || 0)) return
  if (local >= 0) {
    c.el.currentTime = local
    c.el.play().catch(() => {})
  } else {
    c.timer = setTimeout(() => {
      if (!playing) return
      c.el.currentTime = 0
      c.el.play().catch(() => {})
    }, -local * 1000)
  }
}

const emit = () => stateHandlers.forEach(f => f(playing))

export function play () {
  if (!hasFiles() || playing) return
  ensureCtx()
  if (pos0 >= ui.dur - 0.05) pos0 = 0
  for (const id of fileIds()) startAt(id, pos0)
  t0 = actx.currentTime
  playing = true
  ui.playing = true
  emit()
}

export function pause () {
  if (!playing) return
  pos0 = position()
  playing = false
  ui.playing = false
  for (const id of CHANNELS) {
    clearTimeout(ch[id].timer)
    ch[id].el?.pause()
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

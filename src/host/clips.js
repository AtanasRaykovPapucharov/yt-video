// Клипове: всяка пътечка е списък от откъси от звукови файлове (като в Shotcut).
//
//   clip = { id, file, start, in, out, fin, fout }
//     file  — id на файла (mixer.js пази самия звук)
//     start — къде на общата лента започва (сек)
//     in/out — кой откъс от файла (сек); дължината е out − in
//     fin/fout — плавно начало/край (сек)
//
// Където два клипа в една пътечка се застъпват, звукът преминава плавно от единия в другия.
// Всяка промяна минава оттук — интерфейсът, клавишите и тестовете викат едни и същи функции.
import { reactive } from 'vue'
import { S, ui, CHANNELS } from './settings.js'
import { checkpoint, historyPart } from './history.js'

export const MIN = 0.05          // най-краткият клип (сек)
export const fileDur = reactive({}) // id на файл → дължина (сек), попълва се от mixer.js

const r3 = x => Math.round(x * 1000) / 1000
let n = 0
export const newClipId = () => 'c' + Date.now().toString(36) + (n++).toString(36)

/** Дължина на клипа (докато файлът се зарежда, out може да е null). */
export const len = c => Math.max(MIN, (c.out ?? fileDur[c.file] ?? 1) - c.in)
export const end = c => c.start + len(c)
export const track = ch => S.tracks[ch]

historyPart(
  () => JSON.parse(JSON.stringify(S.tracks)),
  v => { for (const ch of CHANNELS) S.tracks[ch] = v[ch] || []; if (ui.sel && !find(ui.sel)) ui.sel = '' }
)

function sort (ch) { S.tracks[ch].sort((a, b) => a.start - b.start) }

/** { ch, clip, i } или null */
export function find (id) {
  for (const ch of CHANNELS) {
    const i = S.tracks[ch].findIndex(c => c.id === id)
    if (i >= 0) return { ch, clip: S.tracks[ch][i], i }
  }
  return null
}

/** Клипът под позиция t (най-горният, ако се застъпват). */
export function clipAt (ch, t) {
  let hit = null
  for (const c of S.tracks[ch]) if (c.start <= t + 1e-6 && t < end(c) - 1e-6) hit = c
  return hit
}

export const trackEnd = ch => S.tracks[ch].reduce((m, c) => Math.max(m, end(c)), 0)
export const totalEnd = () => Math.max(0, ...CHANNELS.map(trackEnd))

/** Нов клип от целия файл. at — къде на лентата (по подразбиране — след последния клип). */
export function addClip (ch, file, dur, at) {
  const list = S.tracks[ch]
  const start = at ?? (list.length ? trackEnd(ch) : S.mix[ch]?.offset || 0)
  const c = { id: newClipId(), file, start: r3(Math.max(0, start)), in: 0, out: dur == null ? null : r3(dur), fin: 0, fout: 0 }
  list.push(c)
  sort(ch)
  return list.find(x => x.id === c.id)
}

/** Премества клипа (и по желание в друга пътечка). Отмяната се запомня от извикващия — веднъж за цялото влачене. */
export function moveClip (id, start, toCh) {
  const f = find(id)
  if (!f) return
  f.clip.start = r3(Math.max(0, start))
  if (toCh && toCh !== f.ch && S.tracks[toCh]) {
    S.tracks[f.ch].splice(f.i, 1)
    S.tracks[toCh].push(f.clip)
    sort(toCh)
  } else {
    sort(f.ch)
  }
}

/** Реже началото: звукът остава на мястото си, клипът започва по-късно (или по-рано, докъдето има звук). */
export function trimStart (id, newStart) {
  const f = find(id)
  if (!f) return
  const c = f.clip
  const d = Math.max(-c.in, -c.start, Math.min(newStart - c.start, len(c) - MIN))
  c.in = r3(c.in + d)
  c.start = r3(c.start + d)
  fitFades(c)
  sort(f.ch)
}

/** Реже края (не по-далеч от края на файла). */
export function trimEnd (id, newEnd) {
  const f = find(id)
  if (!f) return
  const c = f.clip, max = fileDur[c.file] ?? c.out ?? Infinity
  c.out = r3(Math.min(max, Math.max(c.in + MIN, c.in + newEnd - c.start)))
  fitFades(c)
}

function fitFades (c) {
  const L = len(c)
  c.fin = r3(Math.min(c.fin || 0, L))
  c.fout = r3(Math.min(c.fout || 0, L - c.fin))
}

/** which: 'fin' | 'fout' */
export function setFade (id, which, v) {
  const f = find(id)
  if (!f) return
  const c = f.clip, L = len(c)
  c[which] = r3(Math.max(0, Math.min(v, L - (which === 'fin' ? c.fout : c.fin))))
}

/**
 * Разделя на позиция t. ch — само в тази пътечка; id — само този клип.
 * Без тях — всички клипове под t. Връща новите (десните) половини.
 */
export function split (t, { ch, id } = {}) {
  const hits = []
  for (const k of ch ? [ch] : CHANNELS) {
    for (const c of S.tracks[k]) {
      if (id && c.id !== id) continue
      if (t > c.start + MIN - 1e-6 && t < end(c) - MIN + 1e-6) hits.push([k, c])
    }
  }
  if (!hits.length) return []
  checkpoint()
  const made = []
  for (const [k, c] of hits) {
    const at = r3(c.in + (t - c.start))
    const right = { id: newClipId(), file: c.file, start: r3(t), in: at, out: c.out, fin: 0, fout: c.fout || 0 }
    c.out = at
    c.fout = 0
    fitFades(c)
    fitFades(right)
    S.tracks[k].push(right)
    sort(k)
    made.push(right)
  }
  return made
}

/** Изтрива клипа. ripple — следващите клипове в пътечката се придърпват наляво. */
export function removeClip (id, ripple = false) {
  const f = find(id)
  if (!f) return
  checkpoint()
  const { ch, clip } = f, L = len(clip), e = end(clip)
  S.tracks[ch].splice(f.i, 1)
  if (ripple) for (const c of S.tracks[ch]) if (c.start >= e - 1e-6) c.start = r3(Math.max(0, c.start - L))
  if (ui.sel === id) ui.sel = ''
}

/** Следващият клип в пътечката (по начало). */
function nextOf (f) { return S.tracks[f.ch].slice(f.i + 1).find(c => c.start >= f.clip.start) || null }
function prevEnd (f) {
  let m = 0
  for (const c of S.tracks[f.ch]) if (c !== f.clip && c.start < f.clip.start) m = Math.max(m, end(c))
  return m
}

/** Може ли да се слее със следващия: същият файл, продължение на звука и долепени на лентата. */
export function canJoin (id) {
  const f = find(id)
  if (!f) return false
  const nx = nextOf(f)
  return !!nx && nx.file === f.clip.file && Math.abs(nx.in - f.clip.out) < 0.02 && Math.abs(nx.start - end(f.clip)) < 0.02
}

/** Слива клипа със следващия (обратното на „Раздели“). */
export function joinNext (id) {
  if (!canJoin(id)) return false
  const f = find(id), nx = nextOf(f)
  checkpoint()
  f.clip.out = nx.out
  f.clip.fout = nx.fout || 0
  S.tracks[f.ch].splice(S.tracks[f.ch].indexOf(nx), 1)
  if (ui.sel === nx.id) ui.sel = id
  return true
}

/** Празното място преди клипа (до предишния клип или до началото). */
export function gapBefore (id) {
  const f = find(id)
  return f ? Math.max(0, f.clip.start - prevEnd(f)) : 0
}

/** Затваря празнината пред клипа: той и всички след него се придърпват наляво. */
export function closeGap (id) {
  const g = gapBefore(id)
  if (g < 0.001) return false
  const f = find(id)
  checkpoint()
  const from = f.clip.start
  for (const c of S.tracks[f.ch]) if (c.start >= from - 1e-6) c.start = r3(c.start - g)
  return true
}

/** Подрежда всички клипове в пътечката един след друг, без празни места (от първия нататък). */
export function pack (ch) {
  const list = S.tracks[ch]
  if (list.length < 2) return false
  checkpoint()
  let at = list[0].start
  for (const c of list) { c.start = r3(at); at = end(c) }
  return true
}

/** Премества избрания клип с d сек (клавиши , и .). */
export function nudge (id, d) {
  const f = find(id)
  if (!f) return
  checkpoint()
  moveClip(id, f.clip.start + d)
}

/**
 * Плавни преходи за свирене: ръчните + застъпванията (кръстосан преход).
 * Map id → { fin, fout }
 */
export function fades (ch) {
  const out = new Map()
  const list = S.tracks[ch]
  for (const c of list) out.set(c.id, { fin: c.fin || 0, fout: c.fout || 0 })
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      const ov = Math.min(end(a), end(b)) - b.start
      if (ov <= 0.001) continue
      const fa = out.get(a.id), fb = out.get(b.id)
      if (end(b) >= end(a)) fa.fout = Math.max(fa.fout, ov) // b излиза след a → a затихва, b се усилва
      fb.fin = Math.max(fb.fin, Math.min(ov, len(b)))
    }
  }
  for (const c of list) {
    const f = out.get(c.id), L = len(c)
    f.fin = Math.min(f.fin, L)
    f.fout = Math.min(f.fout, L - f.fin)
  }
  return out
}

/** Сила на клипа в момент x от началото му (0…1) — същото, което се чува. */
export function gainAt (c, f, x) {
  const L = len(c)
  if (x < 0 || x >= L) return 0
  let g = 1
  if (f.fin > 0 && x < f.fin) g = x / f.fin
  if (f.fout > 0 && x > L - f.fout) g = Math.min(g, (L - x) / f.fout)
  return g
}

/**
 * „Магнит“: най-близката точка (начало, позиция на лентата, краища на други клипове) в рамките на tol сек.
 * Връща { t, d } — точката и разстоянието до нея, или null.
 */
export function snapTarget (times, exceptId, tol, playhead = 0) {
  const pts = [0, playhead]
  for (const ch of CHANNELS) for (const c of S.tracks[ch]) if (c.id !== exceptId) pts.push(c.start, end(c))
  let best = null
  for (const t of times) {
    for (const p of pts) {
      const d = p - t
      if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { t: p, d }
    }
  }
  return best
}

/** Махва клипове на файл, който не може да се пусне. */
export function dropFile (file) {
  for (const ch of CHANNELS) S.tracks[ch] = S.tracks[ch].filter(c => c.file !== file)
}

/** Всички файлове, които се ползват от клип. */
export function usedFiles () {
  const s = new Set()
  for (const ch of CHANNELS) for (const c of S.tracks[ch]) s.add(c.file)
  return s
}

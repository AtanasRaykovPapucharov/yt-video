// Пътечката „Кукловод“: действията (изражения, поглед, хедбенг, лента) се записват
// като маркери във времето и се изпълняват отново при всяко пускане.
//
// Дубъл: докато „Дубъл“ е включен и лентата върви, натиснатото се записва.
// Когато спреш, новите маркери заменят старите — но само за действията, които си пипнал,
// и само в изсвирения отрязък. Всичко друго остава.
import { watch } from 'vue'
import { S, ui, sVer } from './settings.js'
import { isPlaying, position, onPlayState } from './mixer.js'
import { checkpoint, undo, redo, resetHistory, historyPart, historyLock } from './history.js'

let events = []    // { id, t, type: 'exp'|'gaze'|'hb'|'lower'|'pip'|'set', who?: кукла (exp) или път на настройка (set), v }
//   set — промяна на настройка по време на дубъл (напр. who: 'bg', v: 'stage'); виж viewAt()
let take = null    // { start, touched: Set<string>, list: [] }
let lastPos = 0
let nextId = 1

const keyOf = e => e.type + (e.who ? ':' + e.who : '')
const bump = () => { ui.perfVer++ }

/* ---------- отмяна / повтори (Ctrl+Z / Ctrl+Shift+Z) — общата история (history.js) ---------- */

const clone = list => list.map(e => ({ ...e }))
historyPart(() => clone(events), v => { events = v; bump() })
historyLock(() => !!take)
const remember = checkpoint
export { undo, redo }

export const getEvents = () => events
export const getTakeEvents = () => take?.list || []
export const hasEvents = () => events.length > 0

export function setEvents (list) {
  events = (Array.isArray(list) ? list : [])
    .filter(e => e && typeof e.t === 'number' && ['exp', 'gaze', 'hb', 'lower', 'pip', 'set'].includes(e.type))
    .map(e => ({ ...e, id: nextId++ }))
    .sort((a, b) => a.t - b.t)
  resetHistory()
  bump()
}

export const exportEvents = () => events.map(({ t, type, who, v }) => (who ? { t, type, who, v } : { t, type, v }))

/** reset — при нов епизод (без отмяна); иначе „Изтрий всички“ може да се отмени. */
export function clearEvents (reset = false) {
  if (reset) resetHistory(); else if (events.length) remember()
  events = []
  bump()
}

export function removeEvent (id) { remember(); events = events.filter(e => e.id !== id); bump() }
/** Маха няколко маркера наведнъж (една стъпка за „Отмени“). */
export function removeEvents (ids) {
  const s = new Set(ids)
  remember()
  events = events.filter(e => !s.has(e.id))
  bump()
}
/** Премества няколко маркера: starts — id → начално време, dt — с колко. */
export function shiftEvents (starts, dt) {
  for (const e of events) if (starts.has(e.id)) e.t = Math.max(0, +(starts.get(e.id) + dt).toFixed(2))
  events.sort((a, b) => a.t - b.t)
  bump()
}

/** Начало на влачене на маркер — запомня се веднъж, не при всяко помръдване. */
export function beginMove () { remember() }

export function moveEvent (id, t) {
  const e = events.find(x => x.id === id)
  if (!e) return
  e.t = Math.max(0, +t.toFixed(2))
  events.sort((a, b) => a.t - b.t)
  bump()
}

/* ---------- прилагане ---------- */

function applyOne (st, e) {
  if (e.type === 'set') return // настройките — във viewAt()
  if (e.type === 'exp') st.exp[e.who] = e.v
  else st[e.type] = e.v
}

function baseState () {
  return { exp: { host: 'calm', guest: 'calm', p3: 'calm', p4: 'calm' }, gaze: 'auto', hb: false, lower: S.lower, pip: S.pip }
}

/** Състоянието на куклите в момент t според пътечката. */
export function stateAt (t) {
  const st = baseState()
  for (const e of effectiveEvents()) { if (e.t > t) break; applyOne(st, e) }
  return st
}

function effectiveEvents () {
  if (!take) return events
  const end = takeNow()
  return events
    .filter(e => !(take.touched.has(keyOf(e)) && e.t >= take.start && e.t <= end))
    .concat(take.list)
    .sort((a, b) => a.t - b.t)
}

function writeUi (st) {
  for (const id in st.exp) ui.exp[id] = st.exp[id]
  ui.gaze = st.gaze
  ui.hb = st.hb
  ui.lower = st.lower
  ui.pip = st.pip
}

/** Скок до позиция: куклите заемат състоянието от пътечката. */
export function syncTo (t) {
  lastPos = t
  if (events.length) writeUi(stateAt(t))
}

/**
 * Вика се на всеки кадър. Докато лентата върви, изпълнява маркерите, които току-що са подминати.
 * Между маркерите можеш да импровизираш — промяната държи до следващия маркер от същия вид.
 */
export function tickPerformance () {
  if (!isPlaying() || take?.clock) return
  const p = position()
  if (p < lastPos) { syncTo(p); return }
  if (events.length) {
    for (const e of events) {
      if (e.t > p) break
      if (e.t > lastPos && !(take && take.touched.has(keyOf(e)) && e.t >= take.start)) applyOne(ui, e)
    }
  }
  lastPos = p
}

/* ---------- запис на дубъл ---------- */

function beginTake (t) {
  take = { start: t, touched: new Set(), list: [], base: viewSnapshot(), last: viewSnapshot() }
  bump()
}

function commitTake (end) {
  if (!take) return
  const t = take
  take = null
  // настройките, сменени по време на дубъла, остават маркери; началото на епизода не се променя
  for (const e of t.list) if (e.type === 'set') setPath(S, e.who, clonePlain(getPath(t.base, e.who)))
  if (t.list.length) {
    remember()
    events = events
      .filter(e => !(t.touched.has(keyOf(e)) && e.t >= t.start && e.t <= end))
      .concat(t.list.map(e => ({ ...e, id: nextId++ })))
      .sort((a, b) => a.t - b.t)
  }
  bump()
}

/**
 * Дубъл на живо: часовникът е времето на записа (clock() — секунди по лентата на епизода).
 * endLiveTake(true) — действията и промените стават маркери; false — нищо не се пази, кадърът остава както е.
 */
export function beginLiveTake (clock) {
  take = { start: clock(), clock, touched: new Set(), list: [], base: viewSnapshot(), last: viewSnapshot() }
  bump()
}
export function endLiveTake (keep) {
  if (!take?.clock) return
  if (keep) commitTake(take.clock())
  else { take = null; bump() }
}

export function toggleTake () {
  if (ui.take) {
    ui.take = false
    commitTake(position())
  } else {
    ui.take = true
    if (isPlaying()) beginTake(position())
  }
}

onPlayState(playing => {
  if (take?.clock) return // дубъл на живо — свой часовник (музиката може да свърши по-рано)
  if (playing) {
    syncTo(position())
    if (ui.take) beginTake(position())
  } else {
    commitTake(position())
  }
})

/**
 * Единственият начин да промениш изражение/поглед/хедбенг/лента.
 * Ако тече дубъл, действието се записва.
 */
const takeNow = () => (take.clock ? take.clock() : position())
const recordingTake = () => !!take && (!!take.clock || isPlaying())

export function perform (type, v, who) {
  applyOne(ui, { type, v, who })
  if (recordingTake()) {
    const e = { id: nextId++, t: +takeNow().toFixed(2), type, v }
    if (who) e.who = who
    take.touched.add(keyOf(e))
    take.list.push(e)
    bump()
  }
}

/* ---------- настройки във времето (промени по време на дубъл) ---------- */

// кои части от настройките са „изглед“ (звукът, клиповете и пултът не се записват във времето)
const NOT_VIEW = new Set(['tracks', 'mix', 'lip', 'duck', 'nod'])
const clonePlain = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
function viewSnapshot () {
  const o = {}
  for (const k in S) if (!NOT_VIEW.has(k)) o[k] = clonePlain(S[k])
  return o
}
export function getPath (o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o) }
export function setPath (o, path, v) {
  const ks = path.split('.'), last = ks.pop()
  if (v === undefined) {
    // нямало е такава стойност — махаме я (и празния обект на елемента в tf)
    const parent = ks.reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o)
    if (!parent || typeof parent !== 'object') return
    delete parent[last]
    if (ks[0] === 'tf' && ks.length === 2 && !Object.keys(parent).length) delete o.tf[ks[1]]
    return
  }
  const parent = ks.reduce((a, k) => (a[k] == null || typeof a[k] !== 'object' ? (a[k] = {}) : a[k]), o)
  parent[last] = v
}
/** Пътищата на листата, които се различават (масивите са едно цяло). */
function diff (a, b, pre = '', out = []) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
  for (const k of keys) {
    const x = a?.[k], y = b?.[k], p = pre ? pre + '.' + k : k
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) diff(x, y, p, out)
    else if (JSON.stringify(x) !== JSON.stringify(y)) out.push(p)
  }
  return out
}

// докато тече дубъл, всяка промяна на настройка става маркер
watch(S, () => {
  if (!recordingTake()) return
  const now = viewSnapshot()
  const changed = diff(take.last, now)
  if (!changed.length) return
  const t = +takeNow().toFixed(2)
  for (const path of changed) {
    const v = clonePlain(getPath(now, path))
    // влачене: до 25 стойности в секунда за пътя (по-честите само обновяват последната)
    const prev = take.list.findLast?.(x => x.type === 'set' && x.who === path)
    if (prev && t - prev.t < 0.04) { prev.v = v; continue }
    const e = { id: nextId++, t, type: 'set', who: path, v }
    take.touched.add(keyOf(e))
    take.list.push(e)
  }
  take.last = now
  bump()
}, { deep: true })

/** Местене и размер на елемент, както се вижда в момента (с промените във времето). */
export function tfNow (id) {
  const v = viewAt(position()).tf?.[id]
  return { dx: v?.dx || 0, dy: v?.dy || 0, s: v?.s ?? 1 }
}

/**
 * Записва местене/размер на елемент (tf = { dx, dy, s }, null — върни го).
 * Без дубъл: ако елементът вече е преместен във времето преди този момент, се поправя
 * последната такава промяна — иначе редакцията не би се видяла. Иначе — началото на епизода.
 */
export function setTfNow (id, tf) {
  const p = 'tf.' + id
  if (!take && ui.mode !== 'live') {
    const t = position(), last = new Map()
    for (const e of events) { if (e.t > t) break; if (e.type === 'set' && (e.who === p || e.who.startsWith(p + '.'))) last.set(e.who, e) }
    if (last.size) {
      const v = tf || { dx: 0, dy: 0, s: 1 }
      for (const [who, e] of last) e.v = who === p ? { ...v } : v[who.slice(p.length + 1)]
      bump()
      return
    }
  }
  if (tf) S.tf[id] = { ...tf }
  else delete S.tf[id]
}

let viewCache = { key: '', v: null }
/**
 * Изгледът в момент t: настройките + маркерите „set“ до t.
 * Без такива маркери (или докато тече дубъл) — самите настройки.
 */
export function viewAt (t) {
  if (take || ui.mode === 'live') return S
  let n = 0
  for (const e of events) { if (e.t > t) break; if (e.type === 'set') n++ }
  if (!n) return S
  const key = sVer.v + '|' + n + '|' + ui.perfVer
  if (viewCache.key === key) return viewCache.v
  const v = { ...viewSnapshot(), tracks: S.tracks, mix: S.mix, lip: S.lip, duck: S.duck, nod: S.nod }
  for (const e of events) { if (e.t > t) break; if (e.type === 'set') setPath(v, e.who, clonePlain(e.v)) }
  viewCache = { key, v }
  return v
}

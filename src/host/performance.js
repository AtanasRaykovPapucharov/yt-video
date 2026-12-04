// Пътечката „Кукловод“: действията (изражения, поглед, хедбенг, лента) се записват
// като маркери във времето и се изпълняват отново при всяко пускане.
//
// Дубъл: докато „Дубъл“ е включен и лентата върви, натиснатото се записва.
// Когато спреш, новите маркери заменят старите — но само за действията, които си пипнал,
// и само в изсвирения отрязък. Всичко друго остава.
import { S, ui } from './settings.js'
import { isPlaying, position, onPlayState } from './mixer.js'

let events = []    // { id, t, type: 'exp'|'gaze'|'hb'|'lower', who?: 'host'|'guest', v }
let take = null    // { start, touched: Set<string>, list: [] }
let lastPos = 0
let nextId = 1

const keyOf = e => e.type + (e.who ? ':' + e.who : '')
const bump = () => { ui.perfVer++ }

export const getEvents = () => events
export const getTakeEvents = () => take?.list || []
export const hasEvents = () => events.length > 0

export function setEvents (list) {
  events = (Array.isArray(list) ? list : [])
    .filter(e => e && typeof e.t === 'number' && ['exp', 'gaze', 'hb', 'lower'].includes(e.type))
    .map(e => ({ ...e, id: nextId++ }))
    .sort((a, b) => a.t - b.t)
  bump()
}

export const exportEvents = () => events.map(({ t, type, who, v }) => (who ? { t, type, who, v } : { t, type, v }))

export function clearEvents () { events = []; bump() }

export function removeEvent (id) { events = events.filter(e => e.id !== id); bump() }

export function moveEvent (id, t) {
  const e = events.find(x => x.id === id)
  if (!e) return
  e.t = Math.max(0, +t.toFixed(2))
  events.sort((a, b) => a.t - b.t)
  bump()
}

/* ---------- прилагане ---------- */

function applyOne (st, e) {
  if (e.type === 'exp') st.exp[e.who] = e.v
  else st[e.type] = e.v
}

function baseState () {
  return { exp: { host: 'calm', guest: 'calm' }, gaze: 'auto', hb: false, lower: S.lower }
}

/** Състоянието на куклите в момент t според пътечката. */
export function stateAt (t) {
  const st = baseState()
  for (const e of effectiveEvents()) { if (e.t > t) break; applyOne(st, e) }
  return st
}

function effectiveEvents () {
  if (!take) return events
  const end = position()
  return events
    .filter(e => !(take.touched.has(keyOf(e)) && e.t >= take.start && e.t <= end))
    .concat(take.list)
    .sort((a, b) => a.t - b.t)
}

function writeUi (st) {
  ui.exp.host = st.exp.host
  ui.exp.guest = st.exp.guest
  ui.gaze = st.gaze
  ui.hb = st.hb
  ui.lower = st.lower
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
  if (!isPlaying()) return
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
  take = { start: t, touched: new Set(), list: [] }
  bump()
}

function commitTake (end) {
  if (!take) return
  const t = take
  take = null
  if (t.list.length) {
    events = events
      .filter(e => !(t.touched.has(keyOf(e)) && e.t >= t.start && e.t <= end))
      .concat(t.list.map(e => ({ ...e, id: nextId++ })))
      .sort((a, b) => a.t - b.t)
  }
  bump()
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
export function perform (type, v, who) {
  applyOne(ui, { type, v, who })
  if (take && isPlaying()) {
    const e = { id: nextId++, t: +position().toFixed(2), type, v }
    if (who) e.who = who
    take.touched.add(keyOf(e))
    take.list.push(e)
    bump()
  }
}

// Видимата част от лентата: приближаване (Ctrl + колелце, + / −, 0), превъртане, следване на позицията.
// ui.tl = { from, len, fit } — от коя секунда, колко секунди; fit — побира целия епизод (по подразбиране).
import { watch } from 'vue'
import { ui } from './settings.js'
import { clamp } from './util.js'

export const MIN_LEN = 2 // най-близко: 2 сек на цялата ширина

/** Целият епизод + малко въздух; поне 30 сек. */
export const fitLen = () => Math.max(30, Math.ceil((ui.dur * 1.1) / 5) * 5)

export function fit () {
  ui.tl.fit = true
  ui.tl.from = 0
  ui.tl.len = fitLen()
}

/** f < 1 — по-близо, f > 1 — по-далеч. at — коя секунда остава на мястото си (под мишката). */
export function zoom (f, at = ui.tl.from + ui.tl.len / 2) {
  const fl = fitLen()
  const len = clamp(ui.tl.len * f, MIN_LEN, fl)
  if (len >= fl - 1e-6) return fit()
  const from = at - (at - ui.tl.from) * (len / ui.tl.len)
  ui.tl.fit = false
  ui.tl.len = len
  ui.tl.from = clamp(from, 0, Math.max(0, fl - len))
}

export const zoomIn = () => zoom(1 / 1.6)
export const zoomOut = () => zoom(1.6)

export function scrollTo (from) {
  if (ui.tl.fit) return
  ui.tl.from = clamp(from, 0, Math.max(0, fitLen() - ui.tl.len))
}
export const scrollBy = dt => scrollTo(ui.tl.from + dt)

/** Позицията излезе от изгледа → прелистване (докато свири или след скок). */
export function follow (p) {
  if (ui.tl.fit) return
  const { from, len } = ui.tl
  if (p > from + len * 0.97 || p < from) scrollTo(p - len * 0.1)
}

watch(() => ui.dur, () => {
  if (ui.tl.fit) fit()
  else if (ui.tl.len >= fitLen()) fit()
  else scrollTo(ui.tl.from)
})

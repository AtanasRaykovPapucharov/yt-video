export const TAU = Math.PI * 2
export const OUT = '#0d0b0b' // цвят на контура
export const HEX = /^#[0-9a-f]{6}$/i

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export function rgb (hex) {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, n >> 8 & 255, n & 255]
}

/** Изсветлява (p > 0) или затъмнява (p < 0) цвят. */
export function shade (hex, p) {
  const c = rgb(hex), f = p < 0 ? 0 : 255, t = Math.abs(p)
  return `rgb(${c.map(v => Math.round(v + (f - v) * t)).join(',')})`
}

export const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`

/** Тъмен или светъл текст върху даден фон. */
export function inkFor (hex) {
  const [r, g, b] = rgb(HEX.test(hex) ? hex : '#000000')
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255 > 0.55 ? '#0d0c0c' : '#f6f1ea'
}

/** Детерминиран генератор — фонът изглежда еднакво при всяко зареждане. */
let seed = 7
export const reseed = s => { seed = s }
export const rnd = () => (seed = seed * 16807 % 2147483647, (seed - 1) / 2147483646)

export function roundRect (g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** Слага шрифт и го смалява, ако текстът е по-широк от max. */
export function fitFont (c, txt, weight, size, fam, max) {
  c.font = `${weight} ${size}px ${fam}`
  const w = c.measureText(txt).width
  if (w > max) {
    size *= max / w
    c.font = `${weight} ${size}px ${fam}`
  }
  return { size, w: Math.min(w, max) }
}

export const fmtDur = s => isFinite(s)
  ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  : '—'

/** Таймкод ЧЧ:ММ:СС:КК (25 кадъра) за REC рамката. */
export function timecode (s) {
  s = Math.max(0, s)
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = Math.floor(s) % 60, f = Math.floor(s % 1 * 25)
  return [h, m, x, f].map(n => String(n).padStart(2, '0')).join(':')
}

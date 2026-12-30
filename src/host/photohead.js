// Водещ от снимка: изрязаното лице от снимката се анимира като кукла.
//
//   look.head = 'photo', look.photo = {
//     img,               — id на снимката (photos.js)
//     cx, cy, rx, ry, rot — овалът на лицето в пиксели на снимката (rot — наклон, радиани)
//     eyes: [[x, y], [x, y]], mouth: [x, y, w] — очите и устата (w — половин ширина)
//     pad,               — колко около лицето да се вземе (коса, уши): 1.1…1.7
//     size,              — размер на главата спрямо тялото: 0.8…1.4
//     filter,            — photo | xerox | comic | duo
//     edge               — soft (меко избледняване) | sticker (бял кант като стикер)
//   }
//
// Анимацията е „изрязана хартия“: челюстта под устата пада, отдолу се вижда тъмна уста;
// клепачи в цвета на кожата мигат; челото се вдига при изненада; главата се обръща към погледа.
import { TAU, clamp } from './util.js'
import { imageFor } from './photos.js'

export const PHOTO_DEFAULTS = { pad: 1.32, size: 1, filter: 'photo', edge: 'sticker' }

const Q = 1.6 // пиксела на единица в кеша (лицето е ≈ 264 единици високо)
const cache = new Map() // ключ → изрязана глава

const geomKey = (p, acc) => [p.img, p.cx, p.cy, p.rx, p.ry, p.rot, p.pad, p.filter, p.edge, p.filter === 'duo' ? acc : ''].join('|')

/** Точка от снимката → единици спрямо центъра на лицето (изправено). */
function toUnits (p, u, x, y) {
  const dx = x - p.cx, dy = y - p.cy, c = Math.cos(-p.rot || 0), s = Math.sin(-p.rot || 0)
  return [(dx * c - dy * s) * u, (dx * s + dy * c) * u]
}

/** Изрязва, оцветява и кешира главата. null — снимката още се зарежда. */
export function photoCut (look) {
  const p = { ...PHOTO_DEFAULTS, ...look.photo }
  const img = imageFor(p.img)
  if (!img) return null
  const key = geomKey(p, look.acc)
  const hit = cache.get(key)
  if (hit && hit.img === img) return hit
  if (cache.size > 12) cache.clear()

  const u = 132 / p.ry // пиксел от снимката → единици: овалът става колкото нарисуваното лице
  const RX = p.rx * p.pad * u, RY = p.ry * p.pad * u, up = p.ry * 0.12 * u // малко повече коса отгоре
  const border = p.edge === 'sticker' ? 10 : 0
  const cw = Math.ceil((RX + border) * 2 * Q), ch = Math.ceil((RY + border) * 2 * Q)
  const c = document.createElement('canvas'); c.width = cw; c.height = ch
  const g = c.getContext('2d')
  if (!g) return null
  // 1) снимката, изправена и мащабирана
  g.save()
  g.translate(cw / 2, ch / 2 + up * Q)
  g.scale(u * Q, u * Q)
  g.rotate(-(p.rot || 0))
  g.translate(-p.cx, -p.cy)
  g.drawImage(img, 0, 0)
  g.restore()
  // 2) стил
  try { stylize(g, cw, ch, p.filter, look.acc) } catch { /* защитен canvas */ }
  // 3) маска: овал с меко избледняване или с твърд ръб
  g.globalCompositeOperation = 'destination-in'
  const ex = cw / 2, ey = ch / 2, ax = RX * Q, ay = RY * Q
  if (p.edge === 'soft') {
    g.save(); g.translate(ex, ey); g.scale(1, ay / ax)
    const rg = g.createRadialGradient(0, 0, ax * 0.72, 0, 0, ax)
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, ax, 0, TAU); g.fill(); g.restore()
  } else {
    g.beginPath(); g.ellipse(ex, ey, ax, ay, 0, 0, TAU); g.fill()
  }
  g.globalCompositeOperation = 'source-over'
  let cut = c
  if (p.edge === 'sticker') { // бял кант с тъмен контур отдолу — като изрязан стикер
    const s = document.createElement('canvas'); s.width = cw; s.height = ch
    const sg = s.getContext('2d')
    sg.beginPath(); sg.ellipse(ex, ey, ax + border * Q, ay + border * Q, 0, 0, TAU)
    sg.fillStyle = '#f6f1e7'; sg.fill(); sg.lineWidth = 3 * Q; sg.strokeStyle = '#0d0b0b'; sg.stroke()
    sg.drawImage(c, 0, 0)
    cut = s
  }

  const eyes = (p.eyes || [[p.cx - p.rx * 0.4, p.cy - p.ry * 0.12], [p.cx + p.rx * 0.4, p.cy - p.ry * 0.12]]).map(([x, y]) => toUnits(p, u, x, y))
  const m = p.mouth || [p.cx, p.cy + p.ry * 0.52, p.rx * 0.3]
  const [mx, my] = toUnits(p, u, m[0], m[1])
  const eyeDist = Math.hypot(eyes[1][0] - eyes[0][0], eyes[1][1] - eyes[0][1]) || 80
  const res = {
    img, cut, w: cw / Q, h: ch / Q, oy: -up, // oy — центърът на изрязаното спрямо центъра на лицето
    eyes, eyeDist, mouth: [mx, my, Math.max(8, m[2] * u)], skin: sampleSkin(img, p), RY: RY - up
  }
  cache.set(key, res)
  return res
}

/** Цветът на кожата (бузите) — за клепачите и врата. */
function sampleSkin (img, p) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 1
    const g = c.getContext('2d', { willReadFrequently: true })
    const m = p.mouth || [p.cx, p.cy + p.ry * 0.52, p.rx * 0.3]
    const y = (p.cy + m[1]) / 2, w = p.rx * 0.28
    let r = 0, gr = 0, b = 0
    for (const sx of [-1, 1]) {
      g.clearRect(0, 0, 1, 1)
      g.drawImage(img, p.cx + sx * p.rx * 0.55 - w / 2, y - w / 2, w, w, 0, 0, 1, 1)
      const d = g.getImageData(0, 0, 1, 1).data
      r += d[0]; gr += d[1]; b += d[2]
    }
    const hx = v => Math.round(v / 2).toString(16).padStart(2, '0')
    return '#' + hx(r) + hx(gr) + hx(b)
  } catch {
    return '#d9a383'
  }
}

/** Стилове: снимка, ксерокс (черно-бяло), комикс (плакатни цветове), дуотон (с цвета на куклата). */
function stylize (g, w, h, filter, acc) {
  if (!filter || filter === 'photo') return
  const d = g.getImageData(0, 0, w, h), px = d.data
  const ar = parseInt(acc.slice(1, 3), 16), ag = parseInt(acc.slice(3, 5), 16), ab = parseInt(acc.slice(5, 7), 16)
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], gg = px[i + 1], b = px[i + 2], y = 0.3 * r + 0.59 * gg + 0.11 * b
    if (filter === 'xerox') {
      const v = clamp((y - 128) * 2.1 + 138 + (Math.random() - 0.5) * 26, 0, 255)
      px[i] = px[i + 1] = px[i + 2] = v
    } else if (filter === 'comic') {
      const lv = v => Math.round(clamp((v - y) * 1.5 + y, 0, 255) / 64) * 64 // повече наситеност, 5 нива
      px[i] = Math.min(255, lv(r)); px[i + 1] = Math.min(255, lv(gg)); px[i + 2] = Math.min(255, lv(b))
    } else if (filter === 'duo') {
      const tt = clamp((y - 40) / 190, 0, 1)
      px[i] = 18 + (ar - 18) * tt; px[i + 1] = 14 + (ag - 14) * tt; px[i + 2] = 20 + (ab - 20) * tt
    }
  }
  g.putImageData(d, 0, 0)
}

export const photoSkin = look => photoCut(look)?.skin || look.skin || '#d9a383'

/**
 * Рисува главата от снимка (в пространството на главата: център на лицето = 0,0).
 * st — състоянието на куклата (уста, мигане, поглед, изражение).
 */
export function drawPhotoHead (ctx, st, look, t) {
  const p = { ...PHOTO_DEFAULTS, ...look.photo }
  const cut = photoCut(look)
  if (!cut) { // снимката още се зарежда — сив овал
    ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.fillStyle = '#3a3532'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    return
  }
  const E = st.exp
  const s = clamp(p.size || 1, 0.6, 1.6)
  ctx.save()
  ctx.scale(s, s)
  // обръщане към погледа: малко отместване и стесняване
  const yaw = st.yaw ?? st.lookX * 0.6
  ctx.translate(yaw * 10, 0)
  ctx.scale(1 - Math.abs(yaw) * 0.08, 1)

  const x0 = -cut.w / 2, y0 = cut.oy - cut.h / 2
  const [mx, my, mw] = cut.mouth
  const open = clamp(st.mouth + E.mouth * 0.6, 0, 1) * mw * 0.95
  const bottom = y0 + cut.h + 20
  const jw = mw * 1.9
  const jaw = dy => { // челюстта: от ъглите на устата надолу до брадичката
    ctx.beginPath()
    ctx.moveTo(mx - jw, my - 1 + dy)
    ctx.quadraticCurveTo(mx - jw * 1.15, my + (bottom - my) * 0.55 + dy, mx, bottom + dy)
    ctx.quadraticCurveTo(mx + jw * 1.15, my + (bottom - my) * 0.55 + dy, mx + jw, my - 1 + dy)
    ctx.closePath()
  }
  // челото се вдига (изненада) или сваля (яд)
  const browDy = clamp(E.browY * 0.55 - st.kick * 4, -12, 8)
  const eyeY = (cut.eyes[0][1] + cut.eyes[1][1]) / 2, eh = cut.eyeDist * 0.13, ew = cut.eyeDist * 0.25
  const browLine = eyeY - eh * 1.5

  // 1) цялото лице (без изрязване — иначе се вижда шев около челюстта)
  ctx.save()
  ctx.drawImage(cut.cut, x0, y0, cut.w, cut.h)
  if (Math.abs(browDy) > 0.3) { // челото — отделно, отместено
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0 - 20, cut.w, browLine - y0 + 20); ctx.clip()
    ctx.drawImage(cut.cut, x0, y0 + browDy, cut.w, cut.h)
    ctx.restore()
  }
  ctx.restore()

  // 2) устата отвътре
  if (open > 0.8) {
    ctx.save()
    ctx.beginPath(); ctx.ellipse(mx, my + open * 0.45, mw * 0.98, open * 0.6 + 2, 0, 0, TAU)
    ctx.fillStyle = '#2a0b0e'; ctx.fill(); ctx.clip()
    ctx.fillStyle = '#efe9df'; ctx.fillRect(mx - mw, my - 4, mw * 2, Math.min(7, open * 0.35) + 3) // горни зъби
    ctx.fillStyle = '#b8424d'; ctx.beginPath(); ctx.ellipse(mx, my + open * 0.95, mw * 0.55, open * 0.28 + 2, 0, 0, TAU); ctx.fill() // език
    ctx.restore()
  }

  // 3) челюстта — пада с отварянето (върху лицето и тъмната уста)
  if (open > 0.8) {
    ctx.save()
    jaw(open); ctx.clip()
    ctx.drawImage(cut.cut, x0, y0 + open, cut.w, cut.h)
    ctx.restore()
  }

  // 4) клепачи: мигане и присвиване (яд)
  const shut = clamp(1 - E.eye * (1 - st.blink), 0, 1)
  if (shut > 0.04) {
    for (const [ex, ey] of cut.eyes) {
      const yy = ey + browDy * 0.3
      ctx.save()
      ctx.beginPath(); ctx.ellipse(ex, yy, ew * 1.15, eh * 1.35, 0, 0, TAU); ctx.clip()
      const top = yy - eh * 1.35, hgt = eh * 2.7 * shut
      ctx.fillStyle = cut.skin; ctx.fillRect(ex - ew * 1.2, top, ew * 2.4, hgt)
      ctx.strokeStyle = 'rgba(20,12,10,.75)'; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(ex - ew * 1.1, top + hgt); ctx.quadraticCurveTo(ex, top + hgt + 3, ex + ew * 1.1, top + hgt); ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}


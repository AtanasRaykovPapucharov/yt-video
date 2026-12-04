// Куклата: тяло, глава, очи, уста, прическа/шапка.
// Рисува се в „единици“ (лице ≈ 224 × 264), после се мащабира с pos.k.
// st — състояние на куклата (уста, поглед, наклон…), S — визията ѝ (settings.host / settings.guest).
import { TAU, OUT, clamp, shade, inkFor, roundRect as rr } from './util.js'

/** Трансформация на главата: кимане, наклон, сплескване при хедбенг. */
function headTransform (ctx, st) {
  ctx.translate(st.headX, st.headY)
  ctx.translate(0, 110)
  ctx.rotate(st.tilt)
  ctx.scale(1, 1 - st.squash)
  ctx.translate(0, -110)
}

export function drawHost (ctx, st, S, t, pos) {
  const mask = S.style === 'mask'
  const face = mask ? '#17171a' : S.skin
  const c = S.cloth
  const br = Math.sin(t * 1.7) * 2 // дишане

  ctx.save()
  ctx.translate(pos.x, pos.y)
  ctx.scale(pos.flip ? -pos.k : pos.k, pos.k) // гостът е огледален — гледа към водещия
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = OUT

  // --- тяло (суичър)
  ctx.save()
  ctx.translate(0, br * 0.5 + st.bodyY)
  ctx.beginPath()
  ctx.moveTo(-310, 1100); ctx.lineTo(-305, 330)
  ctx.bezierCurveTo(-300, 230, -230, 185, -120, 175)
  ctx.lineTo(120, 175)
  ctx.bezierCurveTo(230, 185, 300, 230, 305, 330)
  ctx.lineTo(310, 1100); ctx.closePath()
  let g = ctx.createLinearGradient(0, 170, 0, 760)
  g.addColorStop(0, shade(c, 0.12)); g.addColorStop(1, shade(c, -0.3))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()

  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(-200, 200); ctx.quadraticCurveTo(-225, 300, -215, 420)
  ctx.moveTo(200, 200); ctx.quadraticCurveTo(225, 300, 215, 420)
  ctx.stroke()
  ctx.beginPath() // джоб „кенгуру“
  ctx.moveTo(-175, 640); ctx.lineTo(-120, 480); ctx.lineTo(120, 480); ctx.lineTo(175, 640)
  ctx.stroke()
  ctx.strokeStyle = OUT

  if (S.style !== 'hood') { // свалена качулка зад врата
    ctx.beginPath()
    ctx.moveTo(-155, 205); ctx.quadraticCurveTo(-145, 118, 0, 118)
    ctx.quadraticCurveTo(145, 118, 155, 205); ctx.quadraticCurveTo(0, 175, -155, 205)
    ctx.fillStyle = shade(c, 0.06); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  }

  // нашивка със светкавица
  ctx.save()
  ctx.translate(165, 300); ctx.rotate(0.12)
  ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU)
  ctx.fillStyle = S.acc; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(6, -24); ctx.lineTo(-12, 4); ctx.lineTo(1, 4); ctx.lineTo(-6, 24); ctx.lineTo(13, -5); ctx.lineTo(0, -5); ctx.closePath()
  ctx.fillStyle = inkFor(S.acc); ctx.fill()
  ctx.restore()
  ctx.restore()

  // --- гръб на качулката (зад главата)
  if (S.style === 'hood') {
    ctx.save(); headTransform(ctx, st)
    ctx.beginPath(); ctx.ellipse(0, -5, 158, 184, 0, 0, TAU)
    ctx.fillStyle = shade(c, -0.35); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.restore()
  }

  // --- врат, слушалки, връзки
  ctx.save()
  ctx.translate(0, br * 0.5 + st.bodyY)
  if (S.phones) {
    ctx.lineWidth = 14; ctx.strokeStyle = '#202024'
    ctx.beginPath(); ctx.ellipse(0, 182, 84, 46, 0, Math.PI, TAU); ctx.stroke()
    ctx.strokeStyle = OUT
  }
  g = ctx.createLinearGradient(-40, 0, 40, 0)
  g.addColorStop(0, shade(face, -0.25)); g.addColorStop(0.5, shade(face, -0.08)); g.addColorStop(1, shade(face, -0.25))
  ctx.fillStyle = g; ctx.fillRect(-40, 60, 80, 145)
  ctx.lineWidth = 5; ctx.beginPath()
  ctx.moveTo(-40, 60); ctx.lineTo(-40, 200); ctx.moveTo(40, 60); ctx.lineTo(40, 200); ctx.stroke()
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 128, 40, 14, 0, 0, TAU); ctx.fill()

  ctx.lineWidth = 6; ctx.strokeStyle = '#d9d4cc'; ctx.beginPath()
  ctx.moveTo(-30, 205); ctx.quadraticCurveTo(-40, 270, -44, 335)
  ctx.moveTo(30, 205); ctx.quadraticCurveTo(42, 260, 48, 322)
  ctx.stroke()
  ctx.fillStyle = '#9a958d'; ctx.fillRect(-49, 332, 10, 18); ctx.fillRect(43, 319, 10, 18)
  ctx.strokeStyle = OUT

  if (S.phones) {
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 82, 212); ctx.rotate(s * 0.35)
      rr(ctx, -27, -35, 54, 70, 17); ctx.fillStyle = '#1c1c20'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
      rr(ctx, -17, -24, 34, 48, 10); ctx.strokeStyle = S.acc; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = OUT
      ctx.restore()
    }
  }
  ctx.restore()

  // --- глава
  ctx.save(); headTransform(ctx, st); drawHead(ctx, st, S, face, mask); ctx.restore()
  ctx.restore()
}

function drawHead (ctx, st, S, face, mask) {
  const E = st.exp, skin = S.skin

  // уши
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * 108, 8, 17, 27, 0, 0, TAU)
    ctx.fillStyle = face; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    if (!mask) {
      ctx.beginPath(); ctx.ellipse(s * 110, 10, 7, 14, 0, 0, TAU)
      ctx.strokeStyle = shade(skin, -0.3); ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = OUT
    }
  }
  if (S.pierce && S.style !== 'hood') {
    ctx.beginPath(); ctx.arc(-112, 36, 8, 0, TAU)
    ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = OUT
  }

  // лице
  ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU)
  let g = ctx.createRadialGradient(-30, -45, 10, 0, 0, 150)
  g.addColorStop(0, shade(face, 0.12)); g.addColorStop(1, shade(face, -0.18))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()

  // геометрия на устата
  const open = clamp(st.mouth + E.mouth * 0.6, 0, 1) * 48
  const w = 30 + st.wide * 16 + E.smile * 8 - E.mouth * 16 - open * 0.08
  const my = 66

  if (mask) { // плетена маска с отвори за очите и устата
    ctx.save()
    ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 3; ctx.beginPath()
    for (let x = -110; x < 112; x += 9) { ctx.moveTo(x, -135); ctx.lineTo(x, 135) }
    ctx.stroke(); ctx.restore()
    ctx.strokeStyle = OUT
    rr(ctx, -84, -42, 168, 66, 30)
    g = ctx.createLinearGradient(0, -42, 0, 24); g.addColorStop(0, shade(skin, -0.12)); g.addColorStop(1, skin)
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.beginPath(); ctx.ellipse(0, my + open * 0.32, w + 18, 20 + open * 0.55, 0, 0, TAU)
    ctx.fillStyle = skin; ctx.fill(); ctx.stroke()
  }

  // руменина при усмивка
  if (E.smile > 0.3 && !mask) {
    ctx.fillStyle = `rgba(255,80,80,${0.16 * E.smile})`
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 70, 34, 20, 11, 0, 0, TAU); ctx.fill() }
  }

  // очи или тъмни очила
  const eo = clamp(E.eye * (1 - st.blink), 0, 1.4)
  if (S.glasses) {
    for (const s of [-1, 1]) {
      rr(ctx, s * 44 - 37, -36, 74, 48, 15); ctx.fillStyle = '#0b0b0d'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 5
      ctx.beginPath(); ctx.moveTo(s * 44 - 22, -26); ctx.lineTo(s * 44 - 6, -10); ctx.stroke(); ctx.strokeStyle = OUT
    }
    ctx.lineWidth = 5; ctx.beginPath()
    ctx.moveTo(-8, -22); ctx.quadraticCurveTo(0, -29, 8, -22)
    ctx.moveTo(-81, -22); ctx.lineTo(-106, -18); ctx.moveTo(81, -22); ctx.lineTo(106, -18)
    ctx.stroke()
  } else {
    for (const s of [-1, 1]) eye(ctx, st, s * 44, -8, eo)
  }

  // вежди: E.brow > 0 → намръщен, < 0 → вдигнати
  const by = -52 + E.browY - st.kick * 8
  ctx.strokeStyle = '#1d1512'; ctx.lineWidth = 11
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 46, by - (S.glasses ? 6 : 0)); ctx.rotate(-s * E.brow)
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.quadraticCurveTo(0, -6, 22, 0); ctx.stroke()
    ctx.restore()
  }
  ctx.strokeStyle = OUT
  if (S.pierce) {
    ctx.beginPath(); ctx.arc(72, by + 4, 7, -0.4, Math.PI * 1.2)
    ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = OUT
  }

  // нос (+ халка)
  if (!mask) {
    ctx.strokeStyle = shade(skin, -0.38); ctx.lineWidth = 4; ctx.beginPath()
    ctx.moveTo(3, 0); ctx.quadraticCurveTo(-15, 28, -2, 33); ctx.quadraticCurveTo(6, 35, 12, 29); ctx.stroke()
    if (S.pierce) {
      ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5
      ctx.beginPath(); ctx.arc(2, 38, 6, 0.1, Math.PI - 0.1); ctx.stroke()
    }
    ctx.strokeStyle = OUT
  }

  mouth(ctx, open, w, E.smile, my)
  headwear(ctx, st, S)
}

function eye (ctx, st, x, y, o) {
  if (o < 0.15) { // затворено
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 25, y); ctx.quadraticCurveTo(x, y + 7, x + 25, y); ctx.stroke()
    return
  }
  const ry = 19 * o
  ctx.save()
  ctx.beginPath(); ctx.ellipse(x, y, 25, ry, 0, 0, TAU); ctx.fillStyle = '#fbf7f0'; ctx.fill(); ctx.clip()
  const ix = x + st.lookX * 9, iy = y + st.lookY * 6
  ctx.fillStyle = '#5a3b24'; ctx.beginPath(); ctx.arc(ix, iy, 12, 0, TAU); ctx.fill()
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ix, iy, 6, 0, TAU); ctx.fill()
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ix - 4, iy - 4, 3.5, 0, TAU); ctx.fill()
  ctx.restore()
  ctx.beginPath(); ctx.ellipse(x, y, 25, ry, 0, 0, TAU); ctx.lineWidth = 4.5; ctx.stroke()
}

function mouth (ctx, h, w, smile, my) {
  const cy = my - smile * 9
  if (h < 2.5) { // затворена — линия, извита според изражението
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-w, cy); ctx.quadraticCurveTo(0, my + smile * 12, w, cy); ctx.stroke()
    return
  }
  ctx.beginPath()
  ctx.moveTo(-w, cy)
  ctx.quadraticCurveTo(0, cy - h * 0.35 + smile * 6, w, cy)
  ctx.quadraticCurveTo(0, cy + h * 1.5 + smile * 8, -w, cy)
  ctx.closePath()
  ctx.save(); ctx.fillStyle = '#3a0d12'; ctx.fill(); ctx.clip()
  ctx.fillStyle = '#f4f0e8'; ctx.fillRect(-w, cy - h * 0.3 - 6, 2 * w, 6 + h * 0.3) // зъби
  ctx.fillStyle = '#d4545f'; ctx.beginPath(); ctx.ellipse(0, cy + h * 0.72, w * 0.55, h * 0.25 + 4, 0, 0, TAU); ctx.fill() // език
  ctx.restore()
  ctx.lineWidth = 5; ctx.stroke()
}

function headwear (ctx, st, S) {
  let g
  if (S.style === 'hood') {
    // сянка на челото
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
    g = ctx.createLinearGradient(0, -135, 0, -55); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g; ctx.fillRect(-120, -140, 240, 90); ctx.restore()
    // ръб на качулката
    ctx.save(); ctx.beginPath(); ctx.rect(-220, -260, 440, 380); ctx.clip()
    ctx.beginPath()
    ctx.moveTo(152, -6); ctx.ellipse(0, -6, 152, 178, 0, 0, TAU)
    ctx.moveTo(116, 10); ctx.ellipse(0, 10, 116, 142, 0, 0, TAU)
    g = ctx.createLinearGradient(0, -190, 0, 120); g.addColorStop(0, shade(S.cloth, 0.14)); g.addColorStop(1, shade(S.cloth, -0.15))
    ctx.fillStyle = g; ctx.fill('evenodd'); ctx.lineWidth = 5; ctx.stroke(); ctx.restore()
  } else if (S.style === 'mohawk') {
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
    ctx.fillStyle = 'rgba(40,25,20,.22)'; ctx.fillRect(-120, -140, 240, 70); ctx.restore()
    ctx.save(); ctx.translate(0, -122); ctx.rotate(st.hair)
    ctx.beginPath(); ctx.moveTo(-26, 0)
    const n = 6
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.17, len = 112 - Math.abs(i - (n - 1) / 2) * 9
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len)
      if (i < n - 1) { const a2 = a + 0.085; ctx.lineTo(Math.cos(a2) * 46, Math.sin(a2) * 46) }
    }
    ctx.lineTo(26, 0); ctx.closePath()
    g = ctx.createLinearGradient(0, 0, 0, -115); g.addColorStop(0, shade(S.acc, -0.25)); g.addColorStop(1, shade(S.acc, 0.15))
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke(); ctx.restore()
  } else if (S.style === 'beanie') {
    ctx.beginPath(); ctx.moveTo(-122, -48); ctx.bezierCurveTo(-128, -182, 128, -182, 122, -48); ctx.closePath()
    g = ctx.createLinearGradient(0, -170, 0, -48); g.addColorStop(0, shade(S.acc, 0.1)); g.addColorStop(1, shade(S.acc, -0.2))
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    rr(ctx, -128, -74, 256, 42, 14); ctx.fillStyle = shade(S.acc, -0.25); ctx.fill(); ctx.stroke()
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 3; ctx.beginPath()
    for (let x = -112; x <= 112; x += 14) { ctx.moveTo(x, -68); ctx.lineTo(x, -38) }
    ctx.stroke(); ctx.strokeStyle = OUT
    ctx.fillStyle = '#f2ece2'; ctx.fillRect(-22, -66, 44, 24)
    ctx.fillStyle = '#111'; ctx.fillRect(-15, -60, 30, 4); ctx.fillRect(-15, -52, 20, 4)
  }
}


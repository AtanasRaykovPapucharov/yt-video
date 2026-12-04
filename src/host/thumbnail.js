// Миниатюра за YouTube (1280×720): кадър от сцената + голямо заглавие.
import { fitFont, inkFor } from './util.js'

/**
 * frame — canvas с кадъра; o = { title, sub, acc, side: 'left'|'right', badge }
 * Рисува в target (1280×720).
 */
export function drawThumbnail (target, frame, o) {
  const W = 1280, H = 720
  target.width = W
  target.height = H
  const g = target.getContext('2d')
  g.fillStyle = '#111'
  g.fillRect(0, 0, W, H)
  if (frame) {
    // „cover“: запълва кадъра, при Shorts взима средата
    const s = Math.max(W / frame.width, H / frame.height)
    const w = frame.width * s, h = frame.height * s
    g.drawImage(frame, (W - w) / 2, (H - h) / 2 - (frame.height > frame.width ? h * 0.08 : 0), w, h)
  }
  const bottom = o.side === 'bottom'
  const left = o.side === 'left' || bottom
  // затъмняване откъм текста
  const gr = bottom
    ? g.createLinearGradient(0, H, 0, H * 0.35)
    : g.createLinearGradient(left ? 0 : W, 0, left ? W * 0.75 : W * 0.25, 0)
  gr.addColorStop(0, 'rgba(0,0,0,.82)')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, W, H)

  const pad = 56, maxW = bottom ? W - pad * 2 : W * 0.56
  const size = bottom ? 96 : 108, lh = size + 4
  const lines = wrap(g, (o.title || '').toUpperCase(), maxW, size)
  let y = H - pad - (o.sub ? 92 : 20) - (lines.length - 1) * lh
  g.textBaseline = 'alphabetic'
  g.textAlign = bottom ? 'center' : left ? 'left' : 'right'
  const x = bottom ? W / 2 : left ? pad : W - pad
  lines.forEach((ln, i) => {
    const f = fitFont(g, ln, 900, size, 'Unbounded, sans-serif', maxW)
    if (i === lines.length - 1) { // последният ред — в цветна лента
      const bw = f.w + 36, bx = bottom ? x - f.w / 2 - 18 : left ? x - 18 : x - f.w - 18
      g.fillStyle = o.acc
      g.fillRect(bx, y - f.size * 0.86, bw, f.size * 1.08)
      g.fillStyle = inkFor(o.acc)
    } else {
      g.lineWidth = 10; g.strokeStyle = '#000'; g.lineJoin = 'round'
      g.strokeText(ln, x, y)
      g.fillStyle = '#fff'
    }
    g.fillText(ln, x, y)
    y += lh
  })
  if (o.sub) {
    fitFont(g, o.sub, 600, 40, 'Rubik, sans-serif', maxW)
    g.fillStyle = '#f2ece2'
    g.fillText(o.sub, x, H - pad)
  }
  if (o.badge) {
    g.save()
    g.translate(left ? W - 150 : 150, 96)
    g.rotate(left ? 0.12 : -0.12)
    g.fillStyle = o.acc
    g.beginPath(); g.arc(0, 0, 84, 0, Math.PI * 2); g.fill()
    g.lineWidth = 6; g.strokeStyle = '#000'; g.stroke()
    g.fillStyle = inkFor(o.acc); g.textAlign = 'center'; g.textBaseline = 'middle'
    fitFont(g, o.badge.toUpperCase(), 900, 34, 'Unbounded, sans-serif', 140)
    g.fillText(o.badge.toUpperCase(), 0, 2)
    g.restore()
  }
}

/** Разделя заглавието на до 3 реда. */
function wrap (g, text, maxW, size) {
  g.font = `900 ${size}px Unbounded, sans-serif`
  const words = text.split(/\s+/).filter(Boolean), lines = []
  let cur = ''
  for (const w of words) {
    const tryLn = cur ? cur + ' ' + w : w
    if (g.measureText(tryLn).width > maxW && cur) { lines.push(cur); cur = w } else cur = tryLn
  }
  if (cur) lines.push(cur)
  if (lines.length > 3) { const rest = lines.splice(2).join(' '); lines.push(rest) }
  return lines.length ? lines : ['']
}

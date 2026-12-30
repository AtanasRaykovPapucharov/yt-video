// Фонове: статичната част се рисува веднъж в кеш, живата (неон, лъчи) — на всеки кадър.
import { TAU, rgba, rnd, reseed, fitFont, roundRect as rr } from './util.js'

/** Плакат на стената: нарисуван или с истинска снимка (photo). */
function poster (g, k, x, y, w, h, rot, photo) {
  const papers = ['#e9e3d6', '#d9d2c0', '#f0d64a', '#ee8fa6', '#cfd8d4']
  // случайните числа се теглят винаги в същия ред — снимка на един плакат не размества другите
  const paper = papers[Math.floor(rnd() * papers.length)]
  const round = rnd() < 0.5
  const lines = [0, 1, 2, 3].map(() => 0.5 + rnd() * 0.5)
  if (photo && photo.width > photo.height * 1.15) [w, h] = [h * 1.05, w * 1.05] // хоризонтална снимка → хоризонтален плакат
  g.save(); g.translate(x, y); g.rotate(rot)
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-w / 2 + 6 * k, -h / 2 + 8 * k, w, h)
  g.fillStyle = photo ? '#f1ece2' : paper; g.fillRect(-w / 2, -h / 2, w, h)
  if (photo) {
    // снимката запълва плаката с бяла рамка (изрязва се, без да се разтегля)
    const m = 9 * k, iw = w - 2 * m, ih = h - 2 * m
    const s = Math.max(iw / photo.width, ih / photo.height), sw = iw / s, sh = ih / s
    g.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, -w / 2 + m, -h / 2 + m, iw, ih)
    g.fillStyle = 'rgba(60,35,15,.14)'; g.fillRect(-w / 2 + m, -h / 2 + m, iw, ih) // стара хартия под лампата
  } else {
    g.fillStyle = '#151313'; g.fillRect(-w / 2 + 12 * k, -h / 2 + 14 * k, w - 24 * k, h * 0.16)
    g.beginPath()
    if (round) g.arc(0, -h * 0.02, w * 0.28, 0, TAU)
    else { g.moveTo(-w * 0.3, h * 0.18); g.lineTo(0, -h * 0.22); g.lineTo(w * 0.3, h * 0.18); g.closePath() }
    g.fill()
    for (let i = 0; i < 4; i++) g.fillRect(-w / 2 + 12 * k, h * 0.24 + i * 12 * k, (w - 24 * k) * lines[i], 6 * k)
  }
  g.fillStyle = 'rgba(235,230,210,.55)' // тиксо
  g.save(); g.translate(0, -h / 2); g.rotate(-0.1); g.fillRect(-22 * k, -8 * k, 44 * k, 16 * k); g.restore()
  g.restore()
}

function cabinet (g, k, x, y, w, h, isHead) {
  g.fillStyle = '#141317'; g.strokeStyle = '#2c2a33'; g.lineWidth = 3 * k
  rr(g, x, y, w, h, 6 * k); g.fill(); g.stroke()
  if (isHead) {
    g.fillStyle = '#0d0c10'; g.fillRect(x + 12 * k, y + h * 0.3, w - 24 * k, h * 0.4)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#3a3742'; g.beginPath(); g.arc(x + 30 * k + i * (w - 60 * k) / 5, y + h * 0.5, 6 * k, 0, TAU); g.fill()
    }
    return
  }
  g.fillStyle = '#0c0b0e'; g.fillRect(x + 10 * k, y + 10 * k, w - 20 * k, h - 20 * k)
  const r = Math.min(w, h) * 0.2
  for (const [fx, fy] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7]]) {
    const cx = x + w * fx, cy = y + h * fy, gr = g.createRadialGradient(cx, cy, 2, cx, cy, r)
    gr.addColorStop(0, '#2b2930'); gr.addColorStop(0.5, '#151419'); gr.addColorStop(1, '#1f1d24')
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill()
  }
}

/**
 * Статичният фон като отделен canvas.
 * photoAt(i) — истинската снимка за плакат i (или null — нарисуван плакат).
 */
export function buildBackground (S, W, H, k, photoAt = () => null) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')
  reseed(11)

  if (S.bg === 'basement') {
    g.fillStyle = '#1a1311'; g.fillRect(0, 0, W, H)
    const bh = 44 * k, bw = 118 * k, m = 5 * k
    const cols = ['#4b2a23', '#40241f', '#552f27', '#3a201b', '#5c3a2e', '#47302a']
    for (let r = 0, y = 0; y < H; r++, y += bh) {
      for (let x = r % 2 ? -bw / 2 : 0; x < W; x += bw) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fillRect(x + m / 2, y + m / 2, bw - m, bh - m)
        if (rnd() < 0.3) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + m / 2, y + m / 2 + (bh - m) * 0.55, bw - m, (bh - m) * 0.45) }
      }
    }
    const spots = S.fmt === 'v'
      ? [[0.14, 0.4], [0.86, 0.43], [0.12, 0.64], [0.88, 0.68]]
      : [[0.09, 0.36], [0.23, 0.64], [0.77, 0.66], [0.92, 0.4], [0.07, 0.8]]
    if (S.show?.posters !== false) spots.forEach(([px, py], i) => poster(g, k, px * W, py * H, (150 + rnd() * 60) * k, (210 + rnd() * 60) * k, (rnd() - 0.5) * 0.25, photoAt(i)))
    // тръба
    g.fillStyle = '#2b2b2e'; g.fillRect(0, 60 * k, W, 22 * k)
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 63 * k, W, 4 * k)
    for (let x = 140 * k; x < W; x += 420 * k) { g.fillStyle = '#1b1b1d'; g.fillRect(x, 54 * k, 16 * k, 34 * k) }
    const lg = g.createRadialGradient(W / 2, H * 0.35, 50 * k, W / 2, H * 0.45, Math.max(W, H) * 0.75)
    lg.addColorStop(0, 'rgba(255,200,150,.08)'); lg.addColorStop(1, 'rgba(0,0,0,.72)')
    g.fillStyle = lg; g.fillRect(0, 0, W, H)
  } else if (S.bg === 'stage') {
    g.fillStyle = '#0b0a0f'; g.fillRect(0, 0, W, H)
    const fy = H * 0.84, fg = g.createLinearGradient(0, fy, 0, H)
    fg.addColorStop(0, '#1b1820'); fg.addColorStop(1, '#070609')
    g.fillStyle = fg; g.fillRect(0, fy, W, H - fy)
    const aw = (S.fmt === 'v' ? 200 : 240) * k, ah = 150 * k, n = S.fmt === 'v' ? 2 : 3
    for (const side of [0, 1]) {
      const x = side ? W - aw - 36 * k : 36 * k
      for (let i = 0; i < n; i++) cabinet(g, k, x, fy - ah * (i + 1), aw, ah - 6 * k, false)
      cabinet(g, k, x + 10 * k, fy - ah * n - 64 * k, aw - 20 * k, 58 * k, true)
    }
  } else if (S.bg === 'dark') {
    const gr = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.5, Math.max(W, H) * 0.7)
    gr.addColorStop(0, '#2e2724'); gr.addColorStop(1, '#0a0909')
    g.fillStyle = gr; g.fillRect(0, 0, W, H)
  } else { // зелен екран за chroma key
    g.fillStyle = '#00b140'; g.fillRect(0, 0, W, H)
  }
  return c
}

/* ---------- готови „спрайтове“ (рисуват се веднъж, после само се копират — много по-бързо) ---------- */

const sprites = new Map()
function sprite (key, w, h, draw) {
  let c = sprites.get(key)
  if (!c) {
    if (sprites.size > 40) sprites.clear() // смяна на цветове/текст — старите не трупат памет
    c = document.createElement('canvas')
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h))
    draw(c.getContext('2d'), c.width, c.height)
    sprites.set(key, c)
  }
  return c
}

/**
 * Живите части на фона.
 * fx = { acc, beat (0..1 импулс на удара), level (сила на музиката/говора), cx, cy (център на кадъра), duo }
 */
export function drawLiveBackground (ctx, S, fx, t, W, H, k) {
  if (S.bg === 'basement') {
    glow(ctx, fx.cx, fx.cy, 470 * k, fx.acc, 0.1 + fx.level * 0.08 + fx.beat * 0.12)
    dust(ctx, fx, t, W, H, k)
    if (S.show.wall && S.wall.trim()) neon(ctx, S, fx, t, W, H, k)
  } else if (S.bg === 'stage') {
    beams(ctx, fx, t, W, H, k)
    dust(ctx, fx, t, W, H, k)
  } else if (S.bg === 'dark') {
    glow(ctx, fx.cx, fx.cy, 420 * k, fx.acc, 0.14 + fx.beat * 0.1)
    dust(ctx, fx, t, W, H, k)
  }
}

/**
 * Мек кръг светлина: градиентът се рисува веднъж в пълен размер и после само се копира 1:1
 * (копирането без мащаб е най-бързото, особено без видеокарта).
 */
function glow (ctx, x, y, r, col, a) {
  r = Math.round(r)
  const c = sprite(`glow|${col}|${r}`, r * 2, r * 2, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(1, rgba(col, 0))
    g.fillStyle = gr; g.fillRect(0, 0, w, w)
  })
  ctx.save(); ctx.globalAlpha = Math.min(1, Math.max(0, a))
  ctx.drawImage(c, Math.round(x - r), Math.round(y - r))
  ctx.restore()
}

const frac = x => x - Math.floor(x)
/** Прашинки, които бавно се носят нагоре в светлината (по-ярки с музиката). */
function dust (ctx, fx, t, W, H, k) {
  ctx.save(); ctx.fillStyle = '#fff3e6'
  const R = 560 * k
  for (let i = 0; i < 40; i++) {
    const r1 = frac(Math.sin(i * 91.7) * 43758.5), r2 = frac(Math.sin(i * 12.9) * 9631.3), r3 = frac(Math.sin(i * 47.1) * 3121.7)
    const x = r1 * W + Math.sin(t * (0.15 + r3 * 0.2) + i) * 46 * k
    const y = H * 1.05 - frac(r2 + t * (0.006 + r3 * 0.012)) * H * 1.1
    const d = Math.hypot(x - fx.cx, y - fx.cy) / R
    if (d >= 1) continue
    ctx.globalAlpha = (1 - d) * (0.22 + 0.16 * Math.sin(t * (0.9 + r2) + i * 2.3)) * (0.7 + fx.level * 0.6)
    ctx.beginPath(); ctx.arc(x, y, (1.2 + r3 * 2.2) * k, 0, TAU); ctx.fill()
  }
  ctx.restore()
}

/** Неонът свети почти равно, с едва доловимо бръмчене, а от време на време премигва (по два пъти). */
function neonFlicker (t) {
  const p = frac(t / 7.3) // веднъж на ~7 сек — кратка повреда
  if (p > 0.93) {
    const q = (p - 0.93) / 0.07
    return q < 0.2 || (q > 0.45 && q < 0.6) ? 0.25 : 0.85
  }
  return 0.93 + Math.sin(t * 61) * 0.035 + Math.sin(t * 17.3) * 0.025
}

function neon (ctx, S, fx, t, W, H, k) {
  const v = S.fmt === 'v', mid = v || fx.duo || fx.pip // водещият в ъгъла → неонът е в средата
  const x = mid ? W / 2 : W * 0.82
  const y = v ? H * 0.17 : fx.duo || fx.pip ? H * 0.15 : H * 0.22
  const col = S.colors?.neon || fx.acc
  const f = fitFont(ctx, S.wall, 800, 58 * k, 'Unbounded, sans-serif', v ? W * 0.8 : W * (fx.duo ? 0.36 : 0.32))
  // светещият надпис се рисува веднъж, вече завъртян (размазването на сянката е скъпо, а завъртяно копиране — бавно)
  const blur = 34 * k, m = blur * 2.2
  const img = sprite(`neon|${S.wall}|${f.size}|${col}|${k}`, f.w + m * 2, f.size * 1.4 + m * 2 + f.w * 0.06, (g, w, h) => {
    g.translate(w / 2, h / 2); g.rotate(-0.05); g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = `800 ${f.size}px Unbounded, sans-serif`
    g.shadowColor = col; g.shadowBlur = blur; g.lineWidth = 5 * k; g.strokeStyle = col
    g.strokeText(S.wall, 0, 0); g.strokeText(S.wall, 0, 0) // два пъти — по-плътен ореол
    g.shadowBlur = 10 * k; g.lineWidth = 1.6 * k; g.strokeStyle = '#fff3ee'
    g.strokeText(S.wall, 0, 0)
  })
  const flick = neonFlicker(t)
  const draw = () => {
    const ix = Math.round(x - img.width / 2), iy = Math.round(y - img.height / 2)
    ctx.save()
    ctx.globalAlpha = flick
    ctx.drawImage(img, ix, iy)
    if (fx.beat > 0.05 && flick > 0.5) { // ударът на музиката: ореолът грейва
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fx.beat * 0.45
      ctx.drawImage(img, ix, iy)
    }
    ctx.restore()
  }
  // fx.wrap — местене/мащаб от редактора на кадъра (и кутийка за избор)
  if (fx.wrap) fx.wrap('neon', { x: x - f.w / 2 - 20 * k, y: y - f.size * 0.75, w: f.w + 40 * k, h: f.size * 1.5 }, draw)
  else draw()
}

/** Сценични прожектори: лъчите се люлеят и изсветляват с музиката. */
function beams (ctx, fx, t, W, H, k) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  const n = 4, L = H * 1.15, spread = 170 * k
  for (let i = 0; i < n; i++) {
    const x0 = W * (0.12 + 0.76 * i / (n - 1))
    const a = Math.sin(t * 0.5 + i * 1.7) * 0.3 + (i < 2 ? 0.22 : -0.22)
    const col = i % 2 ? '#9fb6ff' : fx.acc
    const al = 0.18 + fx.level * 0.15 + fx.beat * (i % 2 ? 0.1 : 0.25)
    ctx.save(); ctx.translate(x0, -20 * k); ctx.rotate(a)
    const g = ctx.createLinearGradient(0, 0, 0, L); g.addColorStop(0, rgba(col, Math.min(1, al))); g.addColorStop(1, rgba(col, 0))
    ctx.fillStyle = g; ctx.beginPath()
    ctx.moveTo(-14 * k, 0); ctx.lineTo(14 * k, 0); ctx.lineTo(spread, L); ctx.lineTo(-spread, L); ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  ctx.restore()
  glow(ctx, fx.cx, H * 0.86, 420 * k, fx.acc, 0.16 + fx.beat * 0.12)
}

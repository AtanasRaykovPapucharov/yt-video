// Кукловодът: на всеки кадър чете пулта, движи двете кукли и рисува сцената.
import { S, P, ui, rt, isDemo, isDuo } from './settings.js'
import { analyse, applyMix } from './mixer.js'
import { tickPerformance } from './performance.js'
import { pollGamepad } from './gamepad.js'
import { drawHost } from './character.js'
import { buildBackground, drawLiveBackground } from './scene.js'
import { clamp, fitFont, inkFor, timecode, roundRect } from './util.js'
import { imageFor } from './photos.js'
import { t as tr } from '@/i18n/index.js'

// Изражения: brow — наклон на веждите, browY — височина, smile — извивка на устата,
// eye — колко са отворени очите, mouth — базово отваряне на устата.
export const EXPRESSIONS = {
  calm: { brow: 0, browY: 0, smile: 0.2, eye: 1, mouth: 0 },
  smile: { brow: -0.06, browY: -5, smile: 1, eye: 0.8, mouth: 0.05 },
  surp: { brow: -0.18, browY: -16, smile: 0, eye: 1.3, mouth: 0.45 },
  angry: { brow: 0.38, browY: 7, smile: -0.8, eye: 0.82, mouth: 0 }
}

const makePuppet = () => ({
  mouth: 0, wide: 0.5, avg: 0.02, kick: 0, talk: 0,
  tilt: 0, tiltT: 0, nextTilt: 0,
  blink: 0, blinkAt: -9, nextBlink: 2 + Math.random() * 2,
  lookX: 0, lookY: 0, lx: 0, ly: 0, nextLook: 1,
  headX: 0, headY: 0, bodyY: 0, squash: 0, hair: 0, hbT: 0,
  exp: { ...EXPRESSIONS.calm }
})
const puppets = { host: makePuppet(), guest: makePuppet() }

const beat = { env: 0, avg: 0.1, last: 0, level: 0 } // ритъм на музиката
const lay = { duoT: 0, ltp: 1, pipT: 0 }             // преход соло ↔ интервю; лента с надписи; водещ в ъгъла
const ptr = { x: 0, y: 0, down: false, time: -9 }     // показалец за ръчен поглед

let cv = null, ctx = null, W = 1920, H = 1080, k = 1.5
let ov = null, octx = null // слой само за прегледа (не влиза във видеото)
let lastLayout = null
let bgCache = null, bgKey = '', grainP = [], scanP = null
let raf = 0, last = 0
const meters = {}

export const getCanvas = () => cv
export const getSize = () => ({ W, H })
export const setMeter = (id, el) => { meters[id] = el }
export const invalidateBackground = () => { bgCache = null }
export const getLayout = () => lastLayout
export const getPuppetState = who => puppets[who]

/** Последният кадър като отделен canvas (за миниатюра). */
export function snapshot () {
  if (!cv) return null
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  c.getContext('2d').drawImage(cv, 0, 0)
  return c
}

export function setSize () {
  if (S.fmt === 'v') { W = 1080; H = 1920 } else { W = 1920; H = 1080 }
  if (cv) { cv.width = W; cv.height = H }
  if (ov) { ov.width = W / 2; ov.height = H / 2 }
  k = S.fmt === 'v' ? W / 560 : H / 720
  bgCache = null
}

/** Показалец над сцената (координати в пиксели на canvas-а). */
export function pointer (x, y, down) {
  ptr.x = x; ptr.y = y
  if (down !== undefined) ptr.down = down
  if (ptr.down) ptr.time = performance.now() / 1000
}

/* ---------- позиции ---------- */

const lerp = (a, b, t) => a + (b - a) * t
const lerpPos = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), k: lerp(a.k, b.k, t) })

const ease = x => x * x * (3 - 2 * x)

/**
 * Рамката на водещия в ъгъла: { x, y, w, h }.
 * Горе вляво се отмества под името на канала; при Shorts долу е над бутоните на YouTube.
 */
export function pipBox () {
  const v = S.fmt === 'v', m = 34 * k, size = clamp(S.pipSize, 0.25, 0.6)
  const h = v ? H * size * 0.62 : H * size, w = h * 0.82
  const left = S.pipCorner[1] === 'l', top = S.pipCorner[0] === 't'
  const logo = left && S.show.channel && S.channel.trim() ? (v ? 120 : 92) * k : 0
  // при Shorts дясната колона (харесване, коментари) е на YouTube — рамката е вляво от нея
  const x = left ? m : (v ? W * 0.84 - m * 0.5 : W - m) - w
  const y = top ? m + logo : (v ? H * 0.8 : H - m) - h
  return { x, y, w, h }
}

function layout () {
  lay.duoT += ((isDuo() ? 1 : 0) - lay.duoT) * 0.07
  lay.pipT += ((ui.pip ? 1 : 0) - lay.pipT) * 0.09
  const e = ease(lay.duoT), pe = ease(lay.pipT), v = S.fmt === 'v'
  const solo = { x: v ? W / 2 : W * 0.57, y: H * 0.47, k }
  const dh = v ? { x: W * 0.3, y: H * 0.56, k: k * 0.56 } : { x: W * 0.29, y: H * 0.5, k: k * 0.86 }
  const dg = v ? { x: W * 0.7, y: H * 0.56, k: k * 0.56 } : { x: W * 0.71, y: H * 0.5, k: k * 0.86 }
  const off = { x: W * 1.35, y: dg.y, k: dg.k }
  let host = lerpPos(solo, dh, e), guest = lerpPos(off, dg, e)
  const box = pipBox()
  if (pe > 0.001) {
    // в рамката се вижда до гърдите: от върха на прическата (≈ −290) до ≈ +410
    const kb = box.h / 700
    host = lerpPos(host, { x: box.x + box.w / 2, y: box.y + 300 * kb, k: kb }, pe)
    // при интервю гостът застава в средата, обърнат към рамката
    const gx = S.pipCorner[1] === 'l' ? W * 0.56 : W * 0.44
    guest = lerpPos(guest, { x: v ? W / 2 : gx, y: H * 0.47, k: v ? k * 0.9 : k }, pe * e)
  }
  // гостът е огледален (гледа наляво към водещия); ако рамката е вдясно — гледа надясно
  const swap = pe >= 0.5 && S.pipCorner[1] === 'r'
  return { host, guest: { ...guest, flip: !swap }, e, pip: pe, box, swap }
}

/* ---------- демо глас ---------- */

function demoVoice (t, who, duo) {
  if (duo && Math.floor(t / 4) % 2 !== who) return { rms: 0.002, ratio: 0.1 } // редуват се на 4 сек
  const phrase = (Math.sin(t * 0.7 + who) + Math.sin(t * 1.9 + 1)) > -0.6 ? 1 : 0
  const syl = Math.pow(Math.max(0, Math.sin(t * 12.5 + Math.sin(t * 3.1) * 2)), 1.5)
  return { rms: phrase * syl * (0.09 + 0.05 * Math.sin(t * 2.3)) + 0.004, ratio: 0.1 + 0.15 * (Math.sin(t * 5.7) * 0.5 + 0.5) }
}

/* ---------- движение ---------- */

function updateBeat (t, m) {
  beat.avg += (m.bass - beat.avg) * 0.04
  if (m.bass > beat.avg * 1.3 && m.bass > 0.2 && t - beat.last > 0.28) { beat.last = t; beat.env = 1 }
  beat.env *= 0.86
  beat.level += (Math.min(1, m.rms * 5) - beat.level) * 0.1
}

/**
 * o = { exp, side (+1 партньорът е вдясно), flip, partnerTalk, active, duo, pos }
 */
function updatePuppet (p, t, dt, a, o) {
  const lip = o.lip
  const target = clamp((a.rms - lip.gate) * 7 * lip.gain, 0, 1)
  p.mouth += (target - p.mouth) * (target > p.mouth ? 0.55 : 0.28) // бързо отваря, по-бавно затваря
  p.wide += (clamp((a.ratio - 0.08) * 3.2, 0, 1) - p.wide) * 0.15
  p.avg += (a.rms - p.avg) * 0.02
  if (a.rms > p.avg * 2 && a.rms > lip.gate * 3 && p.kick < 0.2) p.kick = 1 // акцент → веждите подскачат
  p.kick *= 0.9
  p.talk += ((p.mouth > 0.08 ? 1 : 0) - p.talk) * 0.03
  p.quiet = p.mouth > 0.08 ? 0 : (p.quiet || 0) + dt

  // мигане
  if (t > p.nextBlink) { p.blinkAt = t; p.nextBlink = t + 2 + Math.random() * 3.5 }
  const bt = t - p.blinkAt
  p.blink = bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0

  // поглед: показалец > към партньора > в камерата > свободно
  const dir = o.flip ? -1 : 1 // огледалната кукла има обърнати оси
  let tiltBias = 0, forced = null
  if (o.active && t - ptr.time < 1.5) {
    const gx = clamp((ptr.x - o.pos.x) / (320 * k), -1, 1), gy = clamp((ptr.y - o.pos.y) / (320 * k), -1, 1)
    forced = { x: gx * dir, y: gy }
    tiltBias = gx * 0.07
  } else if (o.duo && (ui.gaze === 'partner' || (ui.gaze === 'auto' && o.partnerTalk > 0.5 && p.talk < 0.5))) {
    forced = { x: o.side * 0.9 * dir, y: 0.05 }
    tiltBias = o.side * 0.05
  } else if (ui.gaze === 'camera') {
    forced = { x: 0, y: 0 }
  }
  if (forced) { p.lx = forced.x; p.ly = forced.y; p.nextLook = t + 0.6 } else if (t > p.nextLook) {
    const r = Math.random()
    p.lx = r < 0.6 ? 0 : (Math.random() - 0.5) * 1.6
    p.ly = r < 0.6 ? 0 : (Math.random() - 0.5) * 0.8
    p.nextLook = t + 0.8 + Math.random() * 2.5
  }
  p.lookX += (p.lx - p.lookX) * 0.25
  p.lookY += (p.ly - p.lookY) * 0.25

  if (t > p.nextTilt) { p.tiltT = (Math.random() - 0.5) * 0.12 * (0.4 + p.talk); p.nextTilt = t + 1.2 + Math.random() * 2.5 }
  p.tilt += (p.tiltT + tiltBias * dir - p.tilt) * 0.06

  const E = EXPRESSIONS[o.exp] || EXPRESSIONS.calm
  // автопилот: когато мълчи и е „спокоен“, от време на време се усмихва леко
  let soft = 0
  if (P.autopilot && o.exp === 'calm' && p.quiet > 2.5) soft = (Math.sin(t * 0.45 + (o.flip ? 1.7 : 0)) > 0.35 ? 0.55 : 0)
  for (const key in E) {
    const goal = soft ? E[key] + (EXPRESSIONS.smile[key] - E[key]) * soft : E[key]
    p.exp[key] += (goal - p.exp[key]) * 0.15
  }

  // глава и тяло: говор + ритъм + хедбенг
  const groove = beat.env * S.nod * (6 + 30 * S.nod) * (1 - p.talk * 0.7)
  let hy = p.mouth * 5 - p.kick * 4 + groove, sq = groove * 0.0012, hair = Math.sin(t * 1.3) * 0.03 - beat.env * S.nod * 0.25
  let by = -p.mouth * 2 + groove * 0.2
  if (ui.hb || ui.autoHb) { // ~126 BPM
    p.hbT += dt
    const ph = p.hbT * Math.PI * 2 * 2.1, d = (1 - Math.cos(ph)) / 2
    hy += d * 38; sq = d * 0.06; hair = -Math.sin(ph) * 0.35; by = d * 8; p.tilt *= 0.9
  }
  p.headY += (hy - p.headY) * 0.5
  p.headX = Math.sin(t * 0.6 + (o.flip ? 2 : 0)) * 3
  p.squash = sq
  p.hair += (hair - p.hair) * 0.4
  p.bodyY = by
}

/* ---------- надписи и ефекти ---------- */

function drawLogo () {
  if (!S.show.channel || !S.channel.trim()) return
  ctx.save(); ctx.translate(40 * k, (S.fmt === 'v' ? 60 : 36) * k); ctx.rotate(-0.035)
  const f = fitFont(ctx, S.channel, 900, 26 * k, 'Unbounded, sans-serif', W * 0.5)
  const p = 14 * k, h = f.size + p * 1.4, w = f.w + p * 2 + 8 * k
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(6 * k, 6 * k, w, h)
  ctx.fillStyle = '#f2ece2'; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = S.host.acc; ctx.fillRect(0, 0, 10 * k, h)
  ctx.fillStyle = '#111'; ctx.textBaseline = 'middle'; ctx.fillText(S.channel, p + 8 * k, h / 2 + k)
  ctx.restore()
}

/** Лента: при соло — групата, при интервю — гостът. Скритите с отметка полета не се показват. */
function drawLowerThird (duo, L) {
  lay.ltp += ((ui.lower ? 1 : 0) - lay.ltp) * 0.12
  const p = lay.ltp, sh = S.show
  const guest = duo && ((sh.guestName && S.guestName.trim()) || (sh.guestRole && S.guestRole.trim()))
  const title = guest ? (sh.guestName ? S.guestName : '') : (sh.band ? S.band : '')
  const sub = guest ? (sh.guestRole ? S.guestRole : '') : (sh.info ? S.info : '')
  const acc = guest ? S.guest.acc : S.host.acc
  if (p < 0.01 || (!title.trim() && !sub.trim())) return
  const e = 1 - Math.pow(1 - p, 3), v = S.fmt === 'v'
  // при интервю лентата е под госта (вдясно); водещият долу в ъгъла — лентата е от другата страна
  const pipBottom = L.pip > 0.5 && S.pipCorner[0] === 'b'
  let right = guest && !v
  if (pipBottom && !v) right = S.pipCorner[1] === 'l'
  // при Shorts лентата е над бутоните на YouTube (и над рамката на водещия, ако е долу)
  const x0 = (v ? 50 : 70) * k, pad = 20 * k
  const max = (right || pipBottom ? W * 0.5 : W - x0 * 2) - 40 * k
  let y0 = v ? H * 0.64 : H - 210 * k
  if (v && pipBottom) y0 = Math.min(y0, L.box.y - 150 * k)
  const bf = fitFont(ctx, title, 900, 50 * k, 'Unbounded, sans-serif', max)
  const h1 = bf.size + pad * 1.2, w1 = bf.w + pad * 2
  ctx.font = `500 ${26 * k}px Rubik, sans-serif`
  const iw = Math.min(ctx.measureText(sub).width, max), w2 = iw + pad * 2, h2 = 26 * k + pad * 0.9

  ctx.save()
  const bw = Math.max(w1, w2 + 14 * k)
  if (right) ctx.translate(W - x0 - bw + (1 - e) * (bw + x0 + 60 * k), y0) // плъзга се отдясно
  else ctx.translate(x0 - (1 - e) * (Math.max(w1, w2) + x0 + 60 * k), y0) // плъзга се отляво
  ctx.globalAlpha = Math.min(1, p * 1.5); ctx.textBaseline = 'middle'
  if (title.trim()) {
    ctx.fillStyle = acc; ctx.fillRect(0, 0, w1, h1)
    ctx.fillStyle = inkFor(acc); ctx.font = `900 ${bf.size}px Unbounded, sans-serif`
    ctx.fillText(title, pad, h1 / 2 + 2 * k, max)
  }
  if (sub.trim()) {
    ctx.fillStyle = '#0d0c0c'; ctx.fillRect(14 * k, h1, w2, h2)
    ctx.fillStyle = '#f2ece2'; ctx.font = `500 ${26 * k}px Rubik, sans-serif`
    ctx.fillText(sub, 14 * k + pad, h1 + h2 / 2 + k, max)
  }
  ctx.restore()
}

/** Голяма снимка на цял екран, докато водещият е в ъгъла (бавно приближаване). */
function drawPipPhoto (t, a) {
  if (a < 0.01 || !S.pipPhoto) return
  const im = imageFor(S.pipPhoto, S.photoStyle === 'xerox')
  if (!im) return
  const z = 1.04 + Math.sin(t * 0.05) * 0.03
  const s = Math.max(W / im.width, H / im.height) * z
  ctx.save()
  ctx.globalAlpha = a
  ctx.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s)
  const g = ctx.createLinearGradient(0, H * 0.55, 0, H) // долу по-тъмно — за лентата с надписи
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** Водещият: на цял кадър или в рамка в ъгъла (с плавен преход между двете). */
function drawFramedHost (p, t, L) {
  const a = L.pip
  if (a < 0.001) { drawHost(ctx, p, S.host, t, L.host); return }
  const b = L.box
  const x = lerp(0, b.x, a), y = lerp(0, b.y, a), w = lerp(W, b.w, a), h = lerp(H, b.h, a), r = 18 * k * a
  ctx.save()
  ctx.globalAlpha = a * 0.5 // сянка
  ctx.fillStyle = '#000'; roundRect(ctx, x + 10 * k, y + 12 * k, w, h, r); ctx.fill()
  ctx.globalAlpha = 1
  roundRect(ctx, x, y, w, h, r); ctx.clip()
  const bg = ctx.createLinearGradient(0, y, 0, y + h) // собствен фон в рамката
  bg.addColorStop(0, `rgba(42,34,30,${a})`); bg.addColorStop(1, `rgba(14,12,12,${a})`)
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, h)
  drawHost(ctx, p, S.host, t, L.host)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = a
  ctx.strokeStyle = S.host.acc; ctx.lineWidth = 6 * k
  roundRect(ctx, x, y, w, h, r); ctx.stroke()
  ctx.restore()
}

function drawRecFrame (t) {
  const m = 34 * k, L = 60 * k
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4 * k; ctx.beginPath()
  for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
    ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L)
  }
  ctx.stroke()
  ctx.font = `600 ${26 * k}px Rubik, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = '#fff'
  const ty = m + 40 * k
  ctx.fillText('REC', W - m - 24 * k, ty)
  if (Math.floor(t * 1.6) % 2 === 0) { ctx.fillStyle = '#ff2a2a'; ctx.beginPath(); ctx.arc(W - m - 100 * k, ty, 11 * k, 0, Math.PI * 2); ctx.fill() }
  ctx.fillStyle = '#fff'
  ctx.fillText(timecode(ui.recording ? (performance.now() - rt.recStart) / 1000 : ui.pos), W - m - 24 * k, H - m - 40 * k)
  ctx.restore()
}

function makeFx () {
  grainP = []
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 256
    const g = c.getContext('2d'), d = g.createImageData(256, 256)
    for (let j = 0; j < d.data.length; j += 4) { const v = Math.random() * 255; d.data[j] = d.data[j + 1] = d.data[j + 2] = v; d.data[j + 3] = 255 }
    g.putImageData(d, 0, 0)
    grainP.push(ctx.createPattern(c, 'repeat'))
  }
  const s = document.createElement('canvas'); s.width = 4; s.height = 4
  const sg = s.getContext('2d'); sg.fillStyle = 'rgba(0,0,0,.22)'; sg.fillRect(0, 0, 4, 2)
  scanP = ctx.createPattern(s, 'repeat')
}

function drawFx () {
  if (S.bg === 'green') return // чист фон за изрязване
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)')
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H)
  if (S.grain) {
    const ox = Math.random() * 256, oy = Math.random() * 256
    ctx.save(); ctx.globalAlpha = 0.06; ctx.scale(2, 2); ctx.translate(-ox, -oy)
    ctx.fillStyle = grainP[Math.floor(Math.random() * 3)]; ctx.fillRect(ox, oy, W / 2, H / 2)
    ctx.restore()
  }
  if (S.scan) { ctx.fillStyle = scanP; ctx.fillRect(0, 0, W, H) }
}

/* ---------- автопилот ---------- */

let autoSince = 0
function autopilot (t, hostTalk, guestTalk, hasMusic) {
  // хедбенг, когато музиката е силна, има ритъм и никой не говори
  const want = P.autopilot && hasMusic && !ui.hb && beat.level > 0.35 && t - beat.last < 0.8 && hostTalk < 0.2 && guestTalk < 0.2
  if (want) { if (!autoSince) autoSince = t } else autoSince = 0
  ui.autoHb = !!autoSince && t - autoSince > 1.2
}

/* ---------- слой за прегледа ---------- */

function drawOverlay (t, L, duo) {
  if (!octx) return
  octx.setTransform(0.5, 0, 0, 0.5, 0, 0)
  octx.clearRect(0, 0, W, H)
  // коя кукла управляваш
  if (P.marker && duo && L.e > 0.9) {
    const pos = ui.puppet === 'guest' ? L.guest : L.host, p = puppets[ui.puppet]
    const x = pos.x, y = pos.y + (p.headY - 212) * pos.k
    const acc = ui.puppet === 'guest' ? S.guest.acc : S.host.acc
    octx.save()
    octx.translate(x, y + Math.sin(t * 4) * 4 * k)
    octx.fillStyle = acc
    octx.beginPath(); octx.moveTo(-14 * k, -18 * k); octx.lineTo(14 * k, -18 * k); octx.lineTo(0, 0); octx.closePath(); octx.fill()
    octx.font = `800 ${17 * k}px Unbounded, sans-serif`; octx.textAlign = 'center'
    octx.fillText(tr(ui.puppet === 'guest' ? 'overlay.guest' : 'overlay.host'), 0, -28 * k)
    octx.restore()
  }
  // зони, които бутоните на YouTube Shorts закриват
  if (P.safe && S.fmt === 'v') {
    octx.save()
    octx.fillStyle = 'rgba(255,255,255,.10)'; octx.strokeStyle = 'rgba(255,255,255,.55)'
    octx.setLineDash([12 * k, 8 * k]); octx.lineWidth = 2 * k
    const zones = [[W * 0.84, H * 0.42, W * 0.16, H * 0.42], [0, H * 0.82, W * 0.84, H * 0.18]]
    for (const [x, y, w, h] of zones) { octx.fillRect(x, y, w, h); octx.strokeRect(x, y, w, h) }
    octx.fillStyle = 'rgba(255,255,255,.8)'; octx.font = `600 ${14 * k}px Rubik, sans-serif`
    octx.fillText(tr('overlay.ytButtons'), 16 * k, H * 0.82 + 26 * k)
    octx.restore()
  }
}

/* ---------- кадър ---------- */

function frame (now) {
  const t = now / 1000, dt = Math.min(0.1, t - (last || t))
  last = t

  tickPerformance()
  const duo = isDuo(), demo = isDemo()
  const music = analyse('music')
  const hostA = demo ? demoVoice(t, 0, duo) : analyse('narr')
  const guestA = demo ? demoVoice(t, 1, duo) : analyse('intv')
  const H_ = puppets.host, G = puppets.guest
  applyMix(H_.mouth > 0.1 || G.mouth > 0.1)
  updateBeat(t, music)
  autopilot(t, H_.talk, G.talk, ui.ch.music.kind !== 'none')

  const L = layout()
  pollGamepad(L, k, pointer)
  updatePuppet(H_, t, dt, hostA, { exp: ui.exp.host, side: L.swap ? -1 : 1, flip: false, partnerTalk: G.talk, active: ui.puppet === 'host', duo, pos: L.host, lip: S.lip.narr })
  updatePuppet(G, t, dt, guestA, { exp: ui.exp.guest, side: L.swap ? 1 : -1, flip: L.guest.flip, partnerTalk: H_.talk, active: ui.puppet === 'guest', duo, pos: L.guest, lip: S.lip.intv })

  // фонът се рисува наново, когато се сменят снимките на плакатите
  const key = [S.bg, S.fmt, S.photos.join(','), S.photoStyle, ui.imgVer].join('|')
  if (!bgCache || key !== bgKey) {
    bgKey = key
    bgCache = buildBackground(S, W, H, k, i => imageFor(S.photos[i], S.photoStyle === 'xerox'))
  }
  ctx.drawImage(bgCache, 0, 0)
  const cx = lerp(lerp(L.host.x, W / 2, L.e), W / 2, L.pip)
  drawLiveBackground(ctx, S, { acc: S.host.acc, beat: beat.env, level: beat.level, cx, cy: H * 0.47, duo: L.e > 0.5, pip: L.pip > 0.5 }, t, W, H, k)
  drawPipPhoto(t, L.pip)
  if (L.e > 0.01) drawHost(ctx, G, S.guest, t, L.guest)
  drawFramedHost(H_, t, L)
  drawLogo()
  if (!rt.clean) drawLowerThird(duo, L)
  drawFx()
  if (S.recf) drawRecFrame(t)
  drawOverlay(t, L, duo)
  lastLayout = L

  const lv = { music: beat.level, narr: demo ? 0 : clamp(hostA.rms * 6, 0, 1), intv: demo ? 0 : clamp(guestA.rms * 6, 0, 1) }
  for (const id in meters) if (meters[id]) meters[id].style.width = (lv[id] * 100).toFixed(1) + '%'

  raf = requestAnimationFrame(frame)
}

/** Свързва кукловода с canvas елемент и пуска анимацията. Връща функция за спиране. */
export function startRenderer (canvas, overlay) {
  cv = canvas
  ctx = cv.getContext('2d')
  ov = overlay || null
  octx = ov ? ov.getContext('2d') : null
  setSize()
  makeFx()
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(frame)
  return () => { cancelAnimationFrame(raf); cv = null; ctx = null; ov = null; octx = null }
}

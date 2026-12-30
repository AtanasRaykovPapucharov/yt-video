// Кукловодът: на всеки кадър чете пулта, движи двете кукли и рисува сцената.
import { S as SETTINGS, P, ui, rt, isDemo, cast, visibleCast, lookOf } from './settings.js'
import { analyse, applyMix, position, isPlaying } from './mixer.js'
import { tickPerformance, viewAt } from './performance.js'
import { mediaSource, syncVideos } from './media.js'
import { liveVoice } from './live.js'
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

const sp = (x = 0) => ({ x, v: 0 }) // пружина: положение и скорост
const makePuppet = () => ({
  mouth: 0, mouthT: 0, wide: 0.5, round: 0, avg: 0.02, kick: 0, talk: 0, quiet: 0,
  tilt: 0, tiltT: 0, nextTilt: 0,
  blink: 0, blinkAt: -9, nextBlink: 2 + Math.random() * 2,
  lookX: 0, lookY: 0, lx: 0, ly: 0, mx: 0, my: 0, nextLook: 1, nextMicro: 0, nextNod: 0,
  headX: 0, headY: 0, hyBase: 0, yaw: 0, bodyX: 0, bodyY: 0, squash: 0, hair: 0, hbT: 0, hbAmp: 0, lastExp: 'calm',
  // пружини: челюст, кимане, обръщане, наклон, коса, тяло и всяко поле на изражението
  jaw: sp(), nod: sp(), yawS: sp(), tiltS: sp(), hairS: sp(), bodyS: sp(),
  es: Object.fromEntries(Object.entries(EXPRESSIONS.calm).map(([key, v]) => [key, sp(v)])),
  exp: { ...EXPRESSIONS.calm }
})
const puppets = {} // id → състояние (уста, поглед, наклон…)
const pup = id => puppets[id] || (puppets[id] = makePuppet())

const beat = { env: 0, avg: 0.1, last: 0, level: 0 } // ритъм на музиката
const lay = { duoT: 0, ltp: 1, pipT: 0 }             // преход соло ↔ интервю; лента с надписи; водещ в ъгъла
const ptr = { x: 0, y: 0, down: false, time: -9 }     // показалец за ръчен поглед

let cv = null, ctx = null, W = 1920, H = 1080, k = 1.5
// S — изгледът в текущия момент: настройките + промените от дубъл (маркерите „set“). Сменя се на всеки кадър.
let S = SETTINGS
let hits = [] // кутийките на елементите в кадъра (за избор със щракване): { id, x, y, w, h }
let ov = null, octx = null // слой само за прегледа (не влиза във видеото)
let lastLayout = null
let bgCache = null, bgKey = '', grainP = []
let raf = 0, last = 0
const meters = {}

export const getCanvas = () => cv
export const getSize = () => ({ W, H })
export const setMeter = (id, el) => { meters[id] = el }
export const invalidateBackground = () => { bgCache = null }
export const getLayout = () => lastLayout
export const getPuppetState = who => pup(who)
export const getHits = () => hits

/* ---------- местене и размер на елементите (S.tf) ---------- */

const tfOf = id => S.tf?.[id]
/** Рисува елемента преместен и мащабиран около центъра му (ax, ay); записва кутийката му. */
function withTf (id, box, draw) {
  const tf = tfOf(id), ax = box.x + box.w / 2, ay = box.y + box.h / 2
  const s = tf?.s || 1, dx = (tf?.dx || 0) * W, dy = (tf?.dy || 0) * H
  if (tf) { ctx.save(); ctx.translate(ax + dx, ay + dy); ctx.scale(s, s); ctx.translate(-ax, -ay) }
  draw()
  if (tf) ctx.restore()
  hits.push({ id, x: ax + dx - box.w * s / 2, y: ay + dy - box.h * s / 2, w: box.w * s, h: box.h * s })
}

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

/* ---------- плавност, еднаква при 30, 60 и 120 кадъра в секунда ---------- */

let DT = 1 / 60 // продължителност на текущия кадър (сек)
/** Приближава goal: f — каква част от разстоянието се изминава за 1/60 сек. */
const approach = (cur, goal, f, dt = DT) => cur + (goal - cur) * (1 - Math.pow(1 - f, dt * 60))
/** Затихване: v·f за всеки 1/60 сек. */
const decay = (v, f, dt = DT) => v * Math.pow(f, dt * 60)
/** Пружина със затихване (s = { x, v }): лек отскок, като при истинско движение. Стъпки по 1/120 сек — стабилна и при бавен кадър. */
function spring (s, goal, stiff, damp, dt = DT) {
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
  for (let i = 0; i < n; i++) { s.v += (stiff * (goal - s.x) - damp * s.v) * h; s.x += s.v * h }
  return s.x
}
/** Бавно, неповтарящо се „плуване“ (сбор от синусоиди с несъизмерими честоти) → -1…1. */
const drift = (t, seed) => Math.sin(t * 0.31 + seed) * 0.55 + Math.sin(t * 0.73 + seed * 2.1) * 0.3 + Math.sin(t * 1.37 + seed * 0.7) * 0.15
const easeOut = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3)
const easeBack = x => { x = clamp(x, 0, 1); const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) }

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

/** Местата на n кукли в кадъра: [{ x, y, k }] (в реда на състава). */
function seats (n) {
  const v = S.fmt === 'v'
  if (v) {
    if (n === 1) return [{ x: W / 2, y: H * 0.47, k }]
    if (n === 2) return [{ x: W * 0.3, y: H * 0.56, k: k * 0.56 }, { x: W * 0.7, y: H * 0.56, k: k * 0.56 }]
    const row = (y, xs, s) => xs.map(x => ({ x: W * x, y: H * y, k: k * s }))
    if (n === 3) return [...row(0.4, [0.5], 0.42), ...row(0.7, [0.27, 0.73], 0.42)]
    return [...row(0.4, [0.27, 0.73], 0.42), ...row(0.7, [0.27, 0.73], 0.42)]
  }
  if (n === 1) return [{ x: W * 0.57, y: H * 0.47, k }]
  if (n === 2) return [{ x: W * 0.29, y: H * 0.5, k: k * 0.86 }, { x: W * 0.71, y: H * 0.5, k: k * 0.86 }]
  if (n === 3) return [0.2, 0.5, 0.8].map(x => ({ x: W * x, y: H * 0.53, k: k * 0.66 }))
  return [0.14, 0.38, 0.62, 0.86].map(x => ({ x: W * x, y: H * 0.56, k: k * 0.52 }))
}

const slots = {} // id → { x, y, k, vis } — текущото (плавно движещо се) място на всяка кукла

function layout () {
  const vis = visibleCast(S), all = cast(S)
  lay.duoT = approach(lay.duoT, vis.length > 1 ? 1 : 0, 0.07)
  lay.pipT = approach(lay.pipT, ui.pip && vis.some(c => c.id === 'host') ? 1 : 0, 0.09)
  const e = ease(lay.duoT), pe = ease(lay.pipT)
  const goals = new Map(seats(vis.length).map((g, i) => [vis[i].id, g]))
  const box = pipBox()
  const btf = tfOf('host')
  if (btf && pe > 0.001) { // рамката на водещия също се мести/мащабира от редактора
    const s = btf.s || 1, cx = box.x + box.w / 2 + (btf.dx || 0) * W, cy = box.y + box.h / 2 + (btf.dy || 0) * H
    box.w *= s; box.h *= s; box.x = cx - box.w / 2; box.y = cy - box.h / 2
  }
  // водещият в ъгъла: останалите заемат кадъра без него
  if (pe > 0.001 && vis.length > 1) {
    const rest = seats(vis.length - 1)
    vis.slice(1).forEach((c, i) => {
      const g = goals.get(c.id), r = rest[i]
      goals.set(c.id, { x: lerp(g.x, r.x === W * 0.57 ? (S.pipCorner[1] === 'l' ? W * 0.56 : W * 0.44) : r.x, pe), y: lerp(g.y, r.y, pe), k: lerp(g.k, r.k * (S.fmt === 'v' ? 0.9 : 1), pe) })
    })
  }
  const pos = {}
  for (const c of all) {
    const g = goals.get(c.id)
    let s = slots[c.id]
    if (!s) {
      const from = g ? (g.x < W / 2 ? -0.35 : 1.35) : 1.35
      s = slots[c.id] = { x: W * from, y: g ? g.y : H * 0.5, k: g ? g.k : k * 0.86, vis: c.id === 'host' && g ? 1 : 0 }
      if (c.id === 'host' && g) Object.assign(s, g)
    }
    if (g) {
      // влиза/мести се с пружина — с едва забележим отскок накрая
      s.sx = s.sx || sp(s.x); s.sy = s.sy || sp(s.y); s.sk = s.sk || sp(s.k)
      s.x = spring(s.sx, g.x, 34, 10.5); s.y = spring(s.sy, g.y, 34, 10.5); s.k = spring(s.sk, g.k, 34, 10.5)
      s.vis = Math.min(1, s.vis + DT * 3)
    } else if (s.vis > 0) { // излиза от кадъра към по-близкия край (ускорява се)
      s.x = approach(s.x, (s.x < W / 2 ? -0.4 : 1.4) * W, 0.07)
      if (s.sx) { s.sx.x = s.x; s.sx.v = 0 }
      if (s.x < -0.3 * W || s.x > 1.3 * W) s.vis = 0
    }
    // местене и размер от редактора на кадъра
    const tf = tfOf(c.id), sc = tf?.s || 1
    pos[c.id] = { x: s.x + (tf?.dx || 0) * W, y: s.y + (tf?.dy || 0) * H, k: s.k * sc, vis: s.vis }
  }
  // водещият в рамката: вижда се до гърдите (от върха на прическата ≈ −290 до ≈ +410)
  if (pe > 0.001) {
    const kb = box.h / 700
    pos.host = { ...lerpPos(pos.host, { x: box.x + box.w / 2, y: box.y + 300 * kb, k: kb }, pe), vis: 1 }
  } else if (!goals.has('host') && slots.host) { // скрит водещ
    slots.host.vis = 0; pos.host.vis = 0
  }
  // всяка кукла гледа към средата на останалите (огледалните гледат наляво)
  const shown = all.filter(c => pos[c.id].vis > 0)
  for (const c of shown) {
    const others = shown.filter(o => o.id !== c.id)
    const cx = others.length ? others.reduce((a, o) => a + pos[o.id].x, 0) / others.length : W / 2
    pos[c.id].side = others.length ? Math.sign(cx - pos[c.id].x) || 1 : 1
    // водещият не се огледава (нашивката); гостите вдясно от него се огледават, за да гледат към него
    pos[c.id].flip = c.id !== 'host' && pos[c.id].side < 0
  }
  return { pos, shown: shown.map(c => c.id), e, pip: pe, box, host: pos.host, guest: pos.guest || pos.host }
}

/* ---------- демо глас ---------- */

function demoVoice (t, who, n) {
  if (n > 1 && Math.floor(t / 4) % n !== who) return { rms: 0.002, ratio: 0.1 } // редуват се на 4 сек
  const phrase = (Math.sin(t * 0.7 + who) + Math.sin(t * 1.9 + 1)) > -0.6 ? 1 : 0
  const syl = Math.pow(Math.max(0, Math.sin(t * 12.5 + Math.sin(t * 3.1) * 2)), 1.5)
  return { rms: phrase * syl * (0.09 + 0.05 * Math.sin(t * 2.3)) + 0.004, ratio: 0.1 + 0.15 * (Math.sin(t * 5.7) * 0.5 + 0.5) }
}

/* ---------- движение ---------- */

function updateBeat (t, m) {
  beat.avg = approach(beat.avg, m.bass, 0.04)
  if (m.bass > beat.avg * 1.3 && m.bass > 0.2 && t - beat.last > 0.28) { beat.last = t; beat.env = 1 }
  beat.env = decay(beat.env, 0.86)
  beat.level = approach(beat.level, Math.min(1, m.rms * 5), 0.1)
}

/**
 * Движението на една кукла за текущия кадър.
 * o = { exp, side (+1 партньорът е вдясно), flip, partnerTalk, active, duo, pos, lip, seed }
 *
 * Всичко е по време (dt), не по кадри — еднакво бързо при 30, 60 и 120 кадъра в секунда.
 * Пружините дават естествен отскок: челюстта, киманията, обръщането на главата, косата, изражението.
 */
function updatePuppet (p, t, dt, a, o) {
  const lip = o.lip, seed = o.seed || 0

  // --- уста: бързо отваря, по-бавно затваря; челюстта следва с лек отскок
  const target = clamp((a.rms - lip.gate) * 7 * lip.gain, 0, 1)
  p.mouthT = approach(p.mouthT, target, target > p.mouthT ? 0.7 : 0.32, dt)
  p.mouth = clamp(spring(p.jaw, p.mouthT, 1700, 58, dt), 0, 1.06)
  p.wide = approach(p.wide, clamp((a.ratio - 0.08) * 3.2, 0, 1), 0.15, dt)
  // тъмните гласни („о“, „у“) при отворена уста → по-кръгла уста
  p.round = approach(p.round, clamp(1 - p.wide * 1.8, 0, 1) * clamp(p.mouth * 2.2, 0, 1), 0.2, dt)
  p.avg = approach(p.avg, a.rms, 0.02, dt)
  if (a.rms > p.avg * 2 && a.rms > lip.gate * 3 && p.kick < 0.2) { // акцент: веждите подскачат, главата кимва
    p.kick = 1
    p.nod.v += 120
  }
  p.kick = decay(p.kick, 0.9, dt)
  p.talk = approach(p.talk, p.mouth > 0.08 ? 1 : 0, 0.03, dt)
  p.quiet = p.mouth > 0.08 ? 0 : p.quiet + dt

  // --- мигане: бързо затваряне, по-бавно отваряне; понякога двойно; по-често, докато говори
  if (t > p.nextBlink) {
    p.blinkAt = t
    p.nextBlink = t + (Math.random() < 0.16 ? 0.3 : (p.talk > 0.5 ? 1.7 : 2.5) + Math.random() * 3.2)
  }
  const bt = t - p.blinkAt
  p.blink = bt < 0.065 ? bt / 0.065 : bt < 0.1 ? 1 : bt < 0.25 ? 1 - ease((bt - 0.1) / 0.15) : 0

  // --- поглед: показалец > към партньора > в камерата > свободно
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
  if (forced) {
    if (Math.abs(forced.x - p.lx) > 0.7 && Math.random() < 0.6) p.blinkAt = t // голямо обръщане на погледа → мигване
    p.lx = forced.x; p.ly = forced.y; p.nextLook = t + 0.6
  } else if (t > p.nextLook) {
    const r = Math.random(), was = p.lx
    p.lx = r < 0.6 ? 0 : (Math.random() - 0.5) * 1.6
    p.ly = r < 0.6 ? 0 : (Math.random() - 0.5) * 0.8
    if (Math.abs(p.lx - was) > 0.7 && Math.random() < 0.5) p.blinkAt = t
    p.nextLook = t + 0.8 + Math.random() * 2.5
  }
  // очите скачат бързо (сакада) и после трепкат едва-едва около точката
  if (t > p.nextMicro) { p.mx = (Math.random() - 0.5) * 0.08; p.my = (Math.random() - 0.5) * 0.06; p.nextMicro = t + 0.25 + Math.random() * 0.6 }
  p.lookX = approach(p.lookX, p.lx + p.mx, 0.45, dt)
  p.lookY = approach(p.lookY, p.ly + p.my, 0.45, dt)
  // главата се обръща след очите (с малко закъснение)
  p.yaw = spring(p.yawS, clamp(p.lookX * 0.6, -0.7, 0.7), 70, 15, dt)

  // --- наклон: от време на време, повече докато говори
  if (t > p.nextTilt) { p.tiltT = (Math.random() - 0.5) * 0.12 * (0.4 + p.talk); p.nextTilt = t + 1.2 + Math.random() * 2.5 }

  // --- слуша: от време на време кимва („аха“)
  const listening = o.duo && o.partnerTalk > 0.5 && p.talk < 0.3
  if (listening && t > p.nextNod) { p.nod.v += 70 + Math.random() * 60; p.nextNod = t + 2 + Math.random() * 3.5 }
  else if (!listening && p.nextNod < t) p.nextNod = t + 1.2

  // --- изражение: всяко поле е пружина — сменя се живо, с лек отскок
  const E = EXPRESSIONS[o.exp] || EXPRESSIONS.calm
  if (o.exp !== p.lastExp) { // „играе“ смяната: изненада — главата се дръпва нагоре, яд — навежда се, усмивка — подскача
    p.nod.v += { surp: -170, angry: 90, smile: -70, calm: 0 }[o.exp] || 0
    if (o.exp === 'surp') p.blinkAt = t - 0.3 // без мигане точно в този миг
    p.lastExp = o.exp
  }
  // автопилот: когато мълчи и е „спокоен“, от време на време се усмихва леко
  let soft = 0
  if (P.autopilot && o.exp === 'calm' && p.quiet > 2.5) soft = (Math.sin(t * 0.45 + seed) > 0.35 ? 0.55 : 0)
  for (const key in E) {
    const goal = soft ? E[key] + (EXPRESSIONS.smile[key] - E[key]) * soft : E[key]
    p.exp[key] = spring(p.es[key], goal, 130, 17, dt)
  }

  // --- глава и тяло: говор + ритъм + хедбенг
  const groove = beat.env * S.nod * (6 + 30 * S.nod) * (1 - p.talk * 0.7)
  const hb = ui.hb || ui.autoHb
  // хедбенгът се засилва и стихва плавно (за ~0,3 сек), а не започва/спира рязко
  p.hbAmp = approach(p.hbAmp, hb ? 1 : 0, 0.12, dt)
  let hy = p.mouth * 5 + groove, sq = groove * 0.0012, by = -p.mouth * 2 + groove * 0.2, hairGoal
  if (p.hbAmp > 0.01) { // ~126 BPM
    p.hbT += dt
    const ph = p.hbT * Math.PI * 2 * 2.1, d = (1 - Math.cos(ph)) / 2 * p.hbAmp
    hy += d * 38; sq += d * 0.06; by += d * 8
    if (hb) hairGoal = -Math.sin(ph) * 0.35 * p.hbAmp
  } else p.hbT = 0
  p.tilt = spring(p.tiltS, (p.tiltT + tiltBias * dir) * (1 - p.hbAmp), 45, 11, dt)
  const prevY = p.headY
  p.hyBase = approach(p.hyBase, hy, 0.5, dt)
  p.headY = p.hyBase + spring(p.nod, 0, 260, 19, dt)
  p.headX = drift(t, seed) * 4 + p.yaw * 10
  p.squash = sq + clamp(-p.nod.v * 0.00012, -0.02, 0.02)
  // коса и уши: закъсняват след главата и се люлеят (инерция)
  const vy = (p.headY - prevY) / Math.max(dt, 1e-3)
  if (hairGoal === undefined) hairGoal = Math.sin(t * 1.3) * 0.03 - beat.env * S.nod * 0.25 - clamp(vy * 0.002, -0.22, 0.22) + clamp(p.tiltS.v * 0.12, -0.15, 0.15)
  p.hair = spring(p.hairS, hairGoal, 90, 7, dt)
  // тялото следва главата с малко закъснение
  p.bodyY = spring(p.bodyS, by, 140, 15, dt)
  p.bodyX = approach(p.bodyX, p.headX * 0.3, 0.08, dt)
}

// за тестовете: движението на една кукла, без да се рисува нищо
export const _motion = { makePuppet, updatePuppet, approach, spring, decay }

/* ---------- надписи и ефекти ---------- */

function drawLogo () {
  if (!S.show.channel || !S.channel.trim()) return
  const x0 = 40 * k, y0 = (S.fmt === 'v' ? 60 : 36) * k, C = S.colors || {}
  const f = fitFont(ctx, S.channel, 900, 26 * k, 'Unbounded, sans-serif', W * 0.5)
  const p = 14 * k, h = f.size + p * 1.4, w = f.w + p * 2 + 8 * k
  withTf('logo', { x: x0, y: y0, w, h }, () => {
    // стикерът леко „подскача“ с удара на музиката
    const bump = beat.env * S.nod * 0.012
    ctx.save(); ctx.translate(x0 + w / 2, y0 + h / 2); ctx.rotate(-0.035 + bump); ctx.scale(1 + bump, 1 + bump); ctx.translate(-w / 2, -h / 2)
    ctx.font = `900 ${f.size}px Unbounded, sans-serif`
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(6 * k, 6 * k, w, h)
    ctx.fillStyle = C.logoBg || '#f2ece2'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = C.logoBar || S.host.acc; ctx.fillRect(0, 0, 10 * k, h)
    ctx.fillStyle = C.logoInk || '#111'; ctx.textBaseline = 'middle'; ctx.fillText(S.channel, p + 8 * k, h / 2 + k)
    ctx.restore()
  })
}

/** Лента: при соло — групата, при интервю — гостът. Скритите с отметка полета не се показват. */
function drawLowerThird (duo, L) {
  lay.ltp = approach(lay.ltp, ui.lower ? 1 : 0, 0.09)
  const p = lay.ltp, sh = S.show
  // името на госта — само при двама; при 3–4 кукли лентата е за групата (иначе застава върху гостите)
  const guest = duo && L.shown.length === 2 && ((sh.guestName && S.guestName.trim()) || (sh.guestRole && S.guestRole.trim()))
  const title = guest ? (sh.guestName ? S.guestName : '') : (sh.band ? S.band : '')
  const sub = guest ? (sh.guestRole ? S.guestRole : '') : (sh.info ? S.info : '')
  const C = S.colors || {}
  const acc = C.lowerBg || (guest ? S.guest.acc : S.host.acc)
  if (p < 0.01 || S.show.lower === false || (!title.trim() && !sub.trim())) return
  const v = S.fmt === 'v'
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

  const bw = Math.max(w1, w2 + 14 * k)
  const bx = right ? W - x0 - bw : x0
  withTf('lower', { x: bx, y: y0, w: bw, h: h1 + (sub.trim() ? h2 : 0) }, () => {
    // влиза на две стъпки: заглавието с лек отскок, вторият ред — малко след него (излиза в обратен ред)
    const sgn = right ? 1 : -1, D = bw + x0 + 60 * k
    const e1 = easeBack(p * 1.25), e2 = easeOut(p * 1.25 - 0.25)
    ctx.save()
    ctx.translate(right ? W - x0 - bw : x0, y0)
    ctx.globalAlpha = Math.min(1, p * 1.5); ctx.textBaseline = 'middle'
    if (title.trim()) {
      ctx.save(); ctx.translate(sgn * (1 - e1) * D, 0)
      ctx.fillStyle = acc; ctx.fillRect(0, 0, w1, h1)
      ctx.fillStyle = C.lowerInk || inkFor(acc); ctx.font = `900 ${bf.size}px Unbounded, sans-serif`
      ctx.fillText(title, pad, h1 / 2 + 2 * k, max)
      ctx.restore()
    }
    if (sub.trim() && e2 > 0) {
      ctx.save(); ctx.translate(sgn * (1 - e2) * D, 0)
      ctx.fillStyle = C.subBg || '#0d0c0c'; ctx.fillRect(14 * k, h1, w2, h2)
      ctx.fillStyle = C.subInk || '#f2ece2'; ctx.font = `500 ${26 * k}px Rubik, sans-serif`
      ctx.fillText(sub, 14 * k + pad, h1 + h2 / 2 + k, max)
      ctx.restore()
    }
    ctx.restore()
  })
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

/**
 * Зърното: 3 плочки шум 512×512 (зрънца 2×2 px), прозрачността е вътре в плочката —
 * рисува се без мащаб и без globalAlpha, което е многократно по-бързо.
 */
function makeFx () {
  grainP = []
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 512
    const g = c.getContext('2d'), d = g.createImageData(512, 512)
    for (let y = 0; y < 512; y += 2) {
      for (let x = 0; x < 512; x += 2) {
        const v = Math.random() * 255
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const j = ((y + dy) * 512 + x + dx) * 4
          d.data[j] = d.data[j + 1] = d.data[j + 2] = v; d.data[j + 3] = 15 // ≈ 6 %
        }
      }
    }
    g.putImageData(d, 0, 0)
    grainP.push(ctx.createPattern(c, 'repeat'))
  }
  fxCache = null
}

let fxCache = null
/**
 * Тъмните краища и линиите на екрана не се менят — рисуват се веднъж в един слой с размера на кадъра
 * и после само се копират 1:1 (вместо градиент и шарка на всеки кадър).
 */
function staticFx (vig, scan) {
  const key = [W, H, vig, scan].join('|')
  if (!fxCache || fxCache.key !== key) {
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d')
    if (vig) {
      const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)')
      g.fillStyle = vg; g.fillRect(0, 0, W, H)
    }
    if (scan) { g.fillStyle = g.createPattern(scanSource(), 'repeat'); g.fillRect(0, 0, W, H) }
    fxCache = { c, key }
  }
  return fxCache.c
}
const scanSource = () => { const s = document.createElement('canvas'); s.width = 4; s.height = 4; const sg = s.getContext('2d'); sg.fillStyle = 'rgba(0,0,0,.22)'; sg.fillRect(0, 0, 4, 2); return s }

function drawFx () {
  if (S.bg === 'green') return // чист фон за изрязване
  const vig = S.show.vignette !== false, scan = !!S.scan
  if (vig || scan) ctx.drawImage(staticFx(vig, scan), 0, 0)
  if (S.grain && grainP.length) {
    // всеки кадър — друга плочка и друго отместване (цели пиксели)
    const ox = Math.floor(Math.random() * 512), oy = Math.floor(Math.random() * 512)
    ctx.save(); ctx.translate(-ox, -oy)
    ctx.fillStyle = grainP[Math.floor(Math.random() * grainP.length)]; ctx.fillRect(ox, oy, W, H)
    ctx.restore()
  }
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
  if (P.marker && duo && L.e > 0.9 && L.pos[ui.puppet]?.vis > 0.9) {
    const pos = L.pos[ui.puppet], p = pup(ui.puppet)
    const x = pos.x, y = pos.y + (p.headY - 212) * pos.k
    const acc = lookOf(ui.puppet)?.acc || S.host.acc
    octx.save()
    octx.translate(x, y + Math.sin(t * 4) * 4 * k)
    octx.fillStyle = acc
    octx.beginPath(); octx.moveTo(-14 * k, -18 * k); octx.lineTo(14 * k, -18 * k); octx.lineTo(0, 0); octx.closePath(); octx.fill()
    octx.font = `800 ${17 * k}px Unbounded, sans-serif`; octx.textAlign = 'center'
    octx.fillText(ui.puppet === 'host' ? tr('overlay.host') : ui.puppet === 'guest' ? tr('overlay.guest') : tr('overlay.puppet', { n: ui.puppet.slice(1) }), 0, -28 * k)
    octx.restore()
  }
  // редактор на кадъра: кутийки на всички елементи, избраният — с дръжки за размера
  if (ui.edit) {
    octx.save()
    octx.lineWidth = 2 * k
    for (const h of hits) {
      const sel = h.id === ui.elSel
      octx.setLineDash(sel ? [] : [10 * k, 7 * k])
      octx.strokeStyle = sel ? '#ff4d2e' : 'rgba(255,255,255,.55)'
      octx.strokeRect(h.x, h.y, h.w, h.h)
      if (sel) {
        octx.fillStyle = '#ff4d2e'
        for (const [x, y] of [[h.x, h.y], [h.x + h.w, h.y], [h.x, h.y + h.h], [h.x + h.w, h.y + h.h]]) octx.fillRect(x - 9 * k, y - 9 * k, 18 * k, 18 * k)
      }
    }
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

let lastError = ''
/** Един кадър. Следващият се заявява най-напред — грешка в рисуването не бива да спре анимацията завинаги. */
function frame (now) {
  raf = requestAnimationFrame(frame)
  try {
    draw(now)
  } catch (e) {
    const msg = String(e?.message || e)
    if (msg !== lastError) { lastError = msg; console.error('[кадър]', e) } // веднъж, а не 60 пъти в секунда
    // недовършеният кадър може да е оставил save() без restore() — чисто начало за следващия
    try { if (ctx?.reset) ctx.reset(); else ctx?.setTransform(1, 0, 0, 1, 0, 0) } catch { /* */ }
  }
}

function draw (now) {
  if (!ctx) return
  const t = now / 1000, dt = Math.min(0.1, Math.max(0.001, t - (last || t - 1 / 60)))
  last = t
  DT = dt

  tickPerformance()
  S = viewAt(position()) // настройките + промените във времето
  hits = []
  const demo = isDemo()
  const music = analyse('music')
  const all = cast(S), nVis = visibleCast(S).length, duo = nVis > 1
  const voice = {}
  all.forEach((c, i) => { voice[c.id] = ui.mode === 'live' ? liveVoice(c.id) : demo ? demoVoice(t, i, nVis) : analyse(c.voice) })
  applyMix(all.some(c => pup(c.id).mouth > 0.1))
  updateBeat(t, music)
  const talk = Math.max(...all.map(c => pup(c.id).talk))
  autopilot(t, talk, 0, ui.ch.music.kind !== 'none')
  syncVideos(S, position(), isPlaying(), ui.mode === 'live' || !ui.dur) // без лента — видеото върви в цикъл

  const L = layout()
  pollGamepad(L, k, pointer)
  all.forEach((c, i) => {
    const pos = L.pos[c.id]
    if (!pos.vis) return
    // кой говори най-много от останалите — към него се гледа при „авто“
    const partnerTalk = Math.max(0, ...all.filter(o => o.id !== c.id && L.pos[o.id].vis).map(o => pup(o.id).talk))
    updatePuppet(pup(c.id), t, dt, voice[c.id], { exp: ui.exp[c.id] || 'calm', side: pos.side, flip: pos.flip, partnerTalk, active: ui.puppet === c.id, duo, pos, lip: S.lip[c.voice] || S.lip.narr, seed: i * 1.7 })
  })

  // фонът се рисува наново, когато се сменят снимките на плакатите
  const key = [S.bg, S.fmt, S.show.posters !== false, S.photos.join(','), S.photoStyle, ui.imgVer].join('|')
  if (!bgCache || key !== bgKey) {
    bgKey = key
    bgCache = buildBackground(S, W, H, k, i => imageFor(S.photos[i], S.photoStyle === 'xerox'))
  }
  ctx.drawImage(bgCache, 0, 0)
  drawMedia('bg', t)
  const cx = lerp(lerp(L.host.x, W / 2, L.e), W / 2, L.pip)
  drawLiveBackground(ctx, S, { acc: S.host.acc, beat: beat.env, level: beat.level, cx, cy: H * 0.47, duo: L.e > 0.5, pip: L.pip > 0.5, wrap: withTf }, t, W, H, k)
  drawPipPhoto(t, L.pip)
  // гостите отзад напред (по-високите — по-назад), водещият най-отпред
  all.filter(c => c.id !== 'host' && L.pos[c.id].vis > 0).sort((a, b) => L.pos[a.id].y - L.pos[b.id].y)
    .forEach(c => { drawHost(ctx, pup(c.id), c.look, t, L.pos[c.id]); puppetHit(c.id, L.pos[c.id]) })
  if (L.pos.host.vis > 0) {
    drawFramedHost(pup('host'), t, L)
    if (L.pip > 0.5) hits.push({ id: 'host', ...L.box }); else puppetHit('host', L.pos.host)
  }
  drawMedia('front', t)
  drawLogo()
  if (!rt.clean) drawLowerThird(duo, L)
  drawFx()
  if (S.recf) drawRecFrame(t)
  drawOverlay(t, L, duo)
  lastLayout = L

  rt.frameMs = (rt.frameMs || 0) * 0.95 + (performance.now() - now) * 0.05 // колко струва кадърът (средно)
  const lv = { music: beat.level }
  for (const c of all) lv[c.voice] = demo ? 0 : clamp(voice[c.id].rms * 6, 0, 1)
  for (const id in meters) if (meters[id]) meters[id].style.width = ((lv[id] || 0) * 100).toFixed(1) + '%'
}

/** Кутийка на кукла (за избор в редактора на кадъра): от прическата до кръста, в рамките на кадъра. */
function puppetHit (id, pos) {
  const x = pos.x - 260 * pos.k, y = pos.y - 330 * pos.k, w = 520 * pos.k, h = Math.min(H - y, 900 * pos.k)
  hits.push({ id, x, y, w, h })
}

/* ---------- снимки и видео в кадъра ---------- */

/** Правоъгълникът на медия според мястото ѝ (фон, ъгъл, среда). */
function mediaRect (m, src) {
  const sw = src.videoWidth || src.width || 16, sh = src.videoHeight || src.height || 9
  if (m.slot === 'bg') {
    const s = Math.max(W / sw, H / sh)
    return { x: (W - sw * s) / 2, y: (H - sh * s) / 2, w: sw * s, h: sh * s }
  }
  const v = S.fmt === 'v', mg = 40 * k
  let w = (v ? W * 0.95 : W) * clamp(m.size || 0.3, 0.08, 1), h = w * sh / sw
  if (h > H * 0.8) { h = H * 0.8; w = h * sw / sh } // висока снимка не излиза от кадъра
  const left = m.slot[1] === 'l', right = m.slot[1] === 'r', top = m.slot[0] === 't', bottom = m.slot[0] === 'b'
  const logo = top && left && S.show.channel && S.channel.trim() ? (v ? 120 : 92) * k : 0
  const x = left ? mg : right ? W - mg - w : (W - w) / 2
  const y = top ? mg + logo : bottom ? (v ? H * 0.8 : H - mg) - h : (H - h) / 2
  return { x, y, w, h }
}

function drawMedia (layer, t) {
  for (const m of S.media || []) {
    if (m.show === false || (layer === 'bg') !== (m.slot === 'bg')) continue
    const src = mediaSource(m)
    if (!src) continue
    const r = mediaRect(m, src), id = 'media:' + m.id
    if (layer === 'bg') {
      // фон: изпълва кадъра, леко потъмнен (за да се четат надписите)
      ctx.save(); ctx.globalAlpha = clamp(m.opacity ?? 1, 0, 1)
      const z = 1 + Math.sin(t * 0.05) * 0.015 // съвсем бавно „дишане“
      ctx.drawImage(src, r.x - r.w * (z - 1) / 2, r.y - r.h * (z - 1) / 2, r.w * z, r.h * z)
      if (m.dim) { ctx.globalAlpha = clamp(m.dim, 0, 0.9); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H) }
      ctx.restore()
      continue
    }
    withTf(id, r, () => {
      ctx.save(); ctx.globalAlpha = clamp(m.opacity ?? 1, 0, 1)
      if (m.frame !== false) {
        const b = 8 * k
        ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(r.x + 10 * k, r.y + 12 * k, r.w, r.h)
        ctx.fillStyle = '#f2ece2'; ctx.fillRect(r.x - b, r.y - b, r.w + b * 2, r.h + b * 2)
      }
      ctx.drawImage(src, r.x, r.y, r.w, r.h)
      ctx.restore()
    })
  }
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

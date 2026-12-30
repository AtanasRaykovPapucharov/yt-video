// Куклата: тяло, глава, очи, уста, прическа/шапка.
// Рисува се в „единици“ (лице ≈ 224 × 264), после се мащабира с pos.k.
// st — състояние на куклата (уста, поглед, наклон…), S — визията ѝ (look).
//
// Визия (look): head — human | skull | robot | alien | cat | bear | dog | photo,
// style — прическа/шапка (hood | mohawk | beanie | mask | long | bob | cap | afro | bun | spikes | bald | none),
// body — hoodie | jacket | tee | none, beard, paint — none | corpse | lips, hair — цвят на косата,
// skin, cloth, acc — цветове, glasses, pierce, phones — аксесоари.
import { TAU, OUT, clamp, shade, inkFor, roundRect as rr } from './util.js'
import { drawPhotoHead, photoSkin } from './photohead.js'

const BONE = '#ece5d6'

/** Готови персонажи за галерията (визия + име). */
export const KINDS = [
  { id: 'hoodie', look: { head: 'human', style: 'hood', body: 'hoodie', skin: '#e0a982', cloth: '#1f1e24', acc: '#ff4d2e', hair: '#2a1f1a', glasses: false, pierce: true, phones: true } },
  { id: 'punk', look: { head: 'human', style: 'mohawk', body: 'jacket', skin: '#e6b48f', cloth: '#18181b', acc: '#39d353', hair: '#39d353', glasses: false, pierce: true, phones: false } },
  { id: 'metal', look: { head: 'human', style: 'long', body: 'jacket', beard: true, skin: '#dca581', cloth: '#121214', acc: '#c9c9c9', hair: '#16110e', glasses: false, pierce: false, phones: false } },
  { id: 'rocker', look: { head: 'human', style: 'bob', body: 'jacket', paint: 'lips', skin: '#f0c3a0', cloth: '#1d1d22', acc: '#ff3d7f', hair: '#b3122e', glasses: false, pierce: true, phones: false } },
  { id: 'blackmetal', look: { head: 'human', style: 'long', body: 'tee', paint: 'corpse', skin: '#efe8df', cloth: '#0d0d0f', acc: '#e6e6e6', hair: '#0e0c0b', glasses: false, pierce: false, phones: false } },
  { id: 'rapper', look: { head: 'human', style: 'cap', body: 'tee', skin: '#8d5a3b', cloth: '#e8e2d6', acc: '#ffb000', hair: '#1a1210', glasses: false, pierce: false, phones: true } },
  { id: 'dj', look: { head: 'human', style: 'beanie', body: 'tee', beard: true, skin: '#c68863', cloth: '#23402f', acc: '#f0d64a', hair: '#3a2416', glasses: true, pierce: false, phones: true } },
  { id: 'funk', look: { head: 'human', style: 'afro', body: 'jacket', skin: '#6b4429', cloth: '#5b2a86', acc: '#ffcc33', hair: '#17100c', glasses: true, pierce: false, phones: false } },
  { id: 'singer', look: { head: 'human', style: 'bun', body: 'tee', paint: 'lips', skin: '#e8b996', cloth: '#2c3e66', acc: '#ff8fab', hair: '#6b3a1e', glasses: false, pierce: true, phones: false } },
  { id: 'spiky', look: { head: 'human', style: 'spikes', body: 'hoodie', skin: '#f1c7a5', cloth: '#3b1f2b', acc: '#38e1ff', hair: '#38e1ff', glasses: false, pierce: true, phones: false } },
  { id: 'baldie', look: { head: 'human', style: 'bald', body: 'jacket', beard: true, skin: '#d29a76', cloth: '#2a2a2e', acc: '#ff4d2e', hair: '#5a4632', glasses: true, pierce: false, phones: false } },
  { id: 'masked', look: { head: 'human', style: 'mask', body: 'hoodie', skin: '#e0a982', cloth: '#1a1a1d', acc: '#ff4d2e', hair: '#2a1f1a', glasses: false, pierce: false, phones: false } },
  { id: 'skull', look: { head: 'skull', style: 'hood', body: 'hoodie', skin: BONE, cloth: '#2b2b30', acc: '#ff4d2e', hair: '#1a1a1a', glasses: false, pierce: false, phones: false } },
  { id: 'robot', look: { head: 'robot', style: 'none', body: 'tee', skin: '#9aa6b2', cloth: '#334155', acc: '#38e1ff', hair: '#222', glasses: false, pierce: false, phones: false } },
  { id: 'alien', look: { head: 'alien', style: 'none', body: 'hoodie', skin: '#7bd17a', cloth: '#2a1f3d', acc: '#c77dff', hair: '#222', glasses: false, pierce: false, phones: true } },
  { id: 'cat', look: { head: 'cat', style: 'none', body: 'hoodie', skin: '#e08a3c', cloth: '#1f2a44', acc: '#ffd166', hair: '#b0622a', glasses: false, pierce: false, phones: false } },
  { id: 'dog', look: { head: 'dog', style: 'none', body: 'tee', skin: '#d9a066', cloth: '#7a1f2b', acc: '#ffd166', hair: '#6b4226', glasses: false, pierce: false, phones: false } },
  { id: 'bear', look: { head: 'bear', style: 'none', body: 'jacket', skin: '#7a5232', cloth: '#2e3b2a', acc: '#f0d64a', hair: '#4a321f', glasses: false, pierce: false, phones: true } }
]

/** Животинските глави: без прически и шапки, без очила и брада. */
export const ANIMALS = ['cat', 'bear', 'dog']

/** Визия с всички полета (по-старите визии нямат head/body/hair…). */
export function fullLook (S) {
  return { head: 'human', style: 'hood', body: 'hoodie', beard: false, paint: 'none', hair: '#2a1f1a', ...S }
}

/** Трансформация на главата: кимане, наклон, сплескване при хедбенг. */
function headTransform (ctx, st) {
  ctx.translate(st.headX, st.headY)
  ctx.translate(0, 110)
  ctx.rotate(st.tilt)
  ctx.scale(1 - Math.abs(st.yaw || 0) * 0.05, 1 - st.squash) // обърната глава изглежда малко по-тясна
  ctx.translate(0, -110)
}

const faceOf = S => (S.head === 'photo' ? photoSkin(S) : S.style === 'mask' && S.head === 'human' ? '#17171a' : S.paint === 'corpse' ? '#efe8df' : S.skin)
// при тези глави качулката и прическите не стават
const hairless = S => ['robot', 'alien', ...ANIMALS].includes(S.head)

export function drawHost (ctx, st, look, t, pos) {
  const S = fullLook(look)
  const face = faceOf(S)
  const c = S.cloth
  const br = Math.sin(t * 1.7) * 2 // дишане

  ctx.save()
  ctx.translate(pos.x, pos.y)
  ctx.scale(pos.flip ? -pos.k : pos.k, pos.k) // гостите вдясно са огледални — гледат към водещия
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = OUT

  const bx = st.bodyX || 0
  if (S.body !== 'none') {
    ctx.save()
    ctx.translate(bx, br * 0.5 + st.bodyY)
    body(ctx, S, c)
    ctx.restore()
  }

  // --- гръб на качулката / дълга коса (зад главата)
  ctx.save(); headTransform(ctx, st)
  if (S.style === 'hood' && !hairless(S) && S.head !== 'photo') {
    ctx.beginPath(); ctx.ellipse(0, -5, 158, 184, 0, 0, TAU)
    ctx.fillStyle = shade(c, -0.35); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  }
  if (!hairless(S) && S.head !== 'photo') hairBack(ctx, st, S)
  ctx.restore()

  // --- врат, слушалки, връзки
  if (S.body !== 'none') {
    ctx.save()
    ctx.translate(bx * 0.6, br * 0.5 + st.bodyY)
    neck(ctx, S, face)
    ctx.restore()
  }

  // --- глава
  ctx.save(); headTransform(ctx, st)
  if (S.head === 'photo') drawPhotoHead(ctx, st, S, t)
  else drawHead(ctx, st, S, face, t)
  ctx.restore()
  ctx.restore()
}

/* ---------- тяло ---------- */

function torso (ctx) {
  ctx.beginPath()
  ctx.moveTo(-310, 1100); ctx.lineTo(-305, 330)
  ctx.bezierCurveTo(-300, 230, -230, 185, -120, 175)
  ctx.lineTo(120, 175)
  ctx.bezierCurveTo(230, 185, 300, 230, 305, 330)
  ctx.lineTo(310, 1100); ctx.closePath()
}

function body (ctx, S, c) {
  torso(ctx)
  const g = ctx.createLinearGradient(0, 170, 0, 760)
  g.addColorStop(0, shade(c, 0.12)); g.addColorStop(1, shade(c, -0.3))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()

  if (S.body === 'jacket') {
    // кожено яке: тениска отдолу, ревери, цип, капси по раменете
    ctx.beginPath(); ctx.moveTo(-70, 178); ctx.lineTo(0, 330); ctx.lineTo(70, 178); ctx.closePath()
    ctx.fillStyle = shade(S.acc, -0.1); ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
    ctx.fillStyle = shade(c, 0.22)
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 70, 178); ctx.lineTo(s * 150, 200); ctx.lineTo(s * 95, 300); ctx.lineTo(s * 10, 420); ctx.closePath()
      ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    }
    ctx.strokeStyle = '#b9b4ab'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(10, 420); ctx.lineTo(10, 1000); ctx.stroke()
    ctx.fillStyle = '#d8d3ca'
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(s * (190 + i * 24), 215 + i * 14, 7, 0, TAU); ctx.fill() }
    ctx.strokeStyle = OUT
    return
  }
  if (S.body === 'tee') {
    // тениска: обло деколте и щампа
    ctx.beginPath(); ctx.ellipse(0, 182, 80, 36, 0, 0, Math.PI)
    ctx.fillStyle = shade(c, -0.25); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.save(); ctx.translate(0, 420)
    ctx.beginPath(); ctx.arc(0, 0, 70, 0, TAU); ctx.fillStyle = S.acc; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.fillStyle = inkFor(S.acc)
    ctx.beginPath(); ctx.moveTo(12, -46); ctx.lineTo(-24, 8); ctx.lineTo(2, 8); ctx.lineTo(-12, 46); ctx.lineTo(26, -10); ctx.lineTo(0, -10); ctx.closePath(); ctx.fill()
    ctx.restore()
    return
  }
  // суитшърт с качулка
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(-200, 200); ctx.quadraticCurveTo(-225, 300, -215, 420)
  ctx.moveTo(200, 200); ctx.quadraticCurveTo(225, 300, 215, 420)
  ctx.stroke()
  ctx.beginPath() // джоб „кенгуру“
  ctx.moveTo(-175, 640); ctx.lineTo(-120, 480); ctx.lineTo(120, 480); ctx.lineTo(175, 640)
  ctx.stroke()
  ctx.strokeStyle = OUT
  if (S.style !== 'hood' || hairless(S) || S.head === 'photo') { // свалена качулка зад врата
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
  // връзки на качулката
  ctx.lineWidth = 6; ctx.strokeStyle = '#d9d4cc'; ctx.beginPath()
  ctx.moveTo(-30, 205); ctx.quadraticCurveTo(-40, 270, -44, 335)
  ctx.moveTo(30, 205); ctx.quadraticCurveTo(42, 260, 48, 322)
  ctx.stroke()
  ctx.fillStyle = '#9a958d'; ctx.fillRect(-49, 332, 10, 18); ctx.fillRect(43, 319, 10, 18)
  ctx.strokeStyle = OUT
}

function neck (ctx, S, face) {
  if (S.phones) {
    ctx.lineWidth = 14; ctx.strokeStyle = '#202024'
    ctx.beginPath(); ctx.ellipse(0, 182, 84, 46, 0, Math.PI, TAU); ctx.stroke()
    ctx.strokeStyle = OUT
  }
  const robot = S.head === 'robot'
  const g = ctx.createLinearGradient(-40, 0, 40, 0)
  g.addColorStop(0, shade(face, -0.25)); g.addColorStop(0.5, shade(face, -0.08)); g.addColorStop(1, shade(face, -0.25))
  ctx.fillStyle = g
  const nw = S.head === 'skull' ? 26 : 40
  ctx.fillRect(-nw, 60, nw * 2, 145)
  ctx.lineWidth = 5; ctx.beginPath()
  ctx.moveTo(-nw, 60); ctx.lineTo(-nw, 200); ctx.moveTo(nw, 60); ctx.lineTo(nw, 200); ctx.stroke()
  if (robot) { // сегменти на металния врат
    ctx.lineWidth = 3; ctx.beginPath()
    for (let y = 120; y < 200; y += 22) { ctx.moveTo(-nw, y); ctx.lineTo(nw, y) }
    ctx.stroke()
  } else {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 128, nw, 14, 0, 0, TAU); ctx.fill()
  }
  if (S.phones) {
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 82, 212); ctx.rotate(s * 0.35)
      rr(ctx, -27, -35, 54, 70, 17); ctx.fillStyle = '#1c1c20'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
      rr(ctx, -17, -24, 34, 48, 10); ctx.strokeStyle = S.acc; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = OUT
      ctx.restore()
    }
  }
}

/* ---------- глава ---------- */

function drawHead (ctx, st, S, face, t) {
  const E = st.exp
  const open = clamp(st.mouth + E.mouth * 0.6, 0, 1) * 48
  if (S.head === 'skull') return skullHead(ctx, st, S, open)
  if (S.head === 'robot') return robotHead(ctx, st, S, open, t)
  if (S.head === 'alien') return alienHead(ctx, st, S, open)
  const mask = S.style === 'mask' && S.head === 'human'
  const skin = S.skin, animal = ANIMALS.includes(S.head)

  // уши
  if (S.head === 'cat') {
    catEars(ctx, st, face, E, t)
  } else if (S.head === 'dog') {
    // кучешките уши висят отпред — рисуват се след лицето
  } else if (S.head === 'bear') {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * 88, -108, 40, 0, TAU); ctx.fillStyle = face; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
      ctx.beginPath(); ctx.arc(s * 88, -108, 20, 0, TAU); ctx.fillStyle = shade(face, -0.3); ctx.fill()
    }
  } else {
    const ex = -(st.yaw || 0) * 7 // обърната глава: ушите отиват на обратната страна
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(s * 108 + ex, 8, 17, 27, 0, 0, TAU)
      ctx.fillStyle = face; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
      if (!mask) {
        ctx.beginPath(); ctx.ellipse(s * 110 + ex, 10, 7, 14, 0, 0, TAU)
        ctx.strokeStyle = shade(skin, -0.3); ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = OUT
      }
    }
    if (S.pierce && S.style !== 'hood') {
      ctx.beginPath(); ctx.arc(-112, 36, 8, 0, TAU)
      ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = OUT
    }
  }

  // лице (котаракът е по-кръгъл, с рошави бузи)
  if (S.head === 'cat') {
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(s * 96, -6); ctx.lineTo(s * 138, 22); ctx.lineTo(s * 112, 40); ctx.lineTo(s * 132, 66); ctx.lineTo(s * 100, 82); ctx.closePath()
      ctx.fillStyle = shade(face, -0.08); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    }
    ctx.beginPath(); ctx.ellipse(0, 6, 120, 124, 0, 0, TAU)
  } else {
    ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU)
  }
  let g = ctx.createRadialGradient(-30, -45, 10, 0, 0, 150)
  g.addColorStop(0, shade(face, 0.12)); g.addColorStop(1, shade(face, -0.18))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()

  // геометрия на устата („о“ — по-тясна и по-висока)
  const round = st.round || 0
  const w = (30 + st.wide * 16 + E.smile * 8 - E.mouth * 16 - open * 0.08) * (1 - round * 0.3)
  const my = 66
  const lidCol = S.paint === 'corpse' ? '#0c0b0b' : mask ? skin : face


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
  if (S.head === 'bear') { // светла муцуна
    ctx.beginPath(); ctx.ellipse(0, 52, 66, 52, 0, 0, TAU); ctx.fillStyle = shade(face, 0.35); ctx.fill()
  }
  if (S.head === 'dog') dogFace(ctx, st, S, face, t)
  if (S.beard && !animal && !mask) beard(ctx, S, open)

  // обърната глава: очите, носът и устата се изместват натам (обем без 3D)
  const fx = (st.yaw || 0) * 14
  ctx.save()
  ctx.translate(fx, 0)

  // руменина при усмивка
  if (E.smile > 0.3 && !mask && S.paint !== 'corpse') {
    ctx.fillStyle = `rgba(255,80,80,${0.16 * E.smile})`
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 70, 34, 20, 11, 0, 0, TAU); ctx.fill() }
  }
  if (S.paint === 'corpse') { // блек метъл грим: черни петна около очите и черти от устата
    ctx.fillStyle = '#0c0b0b'
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 10, -70); ctx.quadraticCurveTo(s * 50, -95, s * 86, -60)
      ctx.lineTo(s * 78, 18); ctx.quadraticCurveTo(s * 50, 40, s * 26, 12); ctx.closePath(); ctx.fill()
    }
    ctx.lineWidth = 6; ctx.strokeStyle = '#0c0b0b'; ctx.beginPath()
    for (const s of [-1, 1]) { ctx.moveTo(s * 22, 80); ctx.lineTo(s * 30, 122) }
    ctx.stroke(); ctx.strokeStyle = OUT
  }

  // очи или тъмни очила (миганието е клепач, а не сплескване на окото)
  const eo = clamp(E.eye, 0, 1.4)
  const squint = clamp((E.smile - 0.4) * 0.4, 0, 0.24) // усмивка → долният клепач се вдига
  if (S.glasses && !animal) {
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
    for (const s of [-1, 1]) {
      const lc = S.head === 'dog' && s < 0 ? S.hair : lidCol // кучето: клепачът на окото с петното е с цвета на петното
      eye(ctx, st, s * 44, -8, eo, S.head === 'cat' ? 'slit' : S.paint === 'corpse' ? 'pale' : '', st.blink, lc, squint, E.eye)
    }
  }

  // вежди: E.brow > 0 → намръщен, < 0 → вдигнати
  const by = -52 + E.browY - st.kick * 8
  ctx.strokeStyle = S.head === 'human' ? shade(S.hair, -0.2) : shade(face, -0.45); ctx.lineWidth = 11
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 46, by - (S.glasses ? 6 : 0)); ctx.rotate(-s * E.brow)
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.quadraticCurveTo(0, -6, 22, 0); ctx.stroke()
    ctx.restore()
  }
  ctx.strokeStyle = OUT
  if (S.pierce && S.head === 'human') {
    ctx.beginPath(); ctx.arc(72, by + 4, 7, -0.4, Math.PI * 1.2)
    ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = OUT
  }

  // нос (най-изпъкналият — измества се най-много)
  ctx.save(); ctx.translate(fx * 0.4, 0)
  if (S.head === 'dog') {
    dogNose(ctx)
  } else if (animal) {
    ctx.beginPath()
    if (S.head === 'cat') {
      // розово носле със заоблени ъгли и „w“ под него
      ctx.moveTo(-13, 25); ctx.quadraticCurveTo(0, 21, 13, 25); ctx.quadraticCurveTo(12, 30, 0, 39); ctx.quadraticCurveTo(-12, 30, -13, 25)
      ctx.fillStyle = '#f08a96'
    } else { ctx.ellipse(0, 30, 20, 13, 0, 0, TAU); ctx.fillStyle = '#1a1210' }
    ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
    if (S.head === 'cat') {
      // „w“-то под носа е отделно — рисува се върху устата (виж по-долу)
      // мустаци — леко помръдват с муцуната
      const wob = Math.sin(t * 2.3) * 1.5 + open * 0.05
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.beginPath()
      for (const s of [-1, 1]) for (const dy of [-6, 6]) { ctx.moveTo(s * 40, 44 + dy); ctx.lineTo(s * 112, 36 + dy * 2.4 + wob) }
      ctx.stroke(); ctx.strokeStyle = OUT
    }
  } else if (!mask) {
    ctx.strokeStyle = shade(skin, -0.38); ctx.lineWidth = 4; ctx.beginPath()
    ctx.moveTo(3, 0); ctx.quadraticCurveTo(-15, 28, -2, 33); ctx.quadraticCurveTo(6, 35, 12, 29); ctx.stroke()
    if (S.pierce) {
      ctx.strokeStyle = '#d7d7dc'; ctx.lineWidth = 3.5
      ctx.beginPath(); ctx.arc(2, 38, 6, 0.1, Math.PI - 0.1); ctx.stroke()
    }
    ctx.strokeStyle = OUT
  }

  ctx.restore() // носът

  if (S.head === 'cat') {
    // затворена уста — самото „w“ под носа; отворена — устата се отваря зад него (w-то остава отгоре)
    // расте от нищото (без черна черта под „w“-то в началото), с тънък контур като на „w“-то,
    // иначе в началото е тъмно петно под носа
    const ch = (open - 8) * 0.9
    mouth(ctx, ch, w * 0.62 * clamp(ch / 9, 0.45, 1), E.smile * 0.6, 53, '', round, false, 3.5)
    ctx.save(); ctx.translate(fx * 0.4, 0)
    ctx.lineWidth = 3.5; ctx.beginPath()
    ctx.moveTo(0, 39); ctx.lineTo(0, 47)
    const up = E.smile * 5
    ctx.moveTo(-16, 49 - up); ctx.quadraticCurveTo(-7, 55, 0, 47); ctx.quadraticCurveTo(7, 55, 16, 49 - up)
    ctx.stroke()
    ctx.restore()
  } else {
    mouth(ctx, open, w, E.smile, my, S.paint === 'lips' ? S.acc : S.paint === 'corpse' ? '#0c0b0b' : '', round)
  }
  // доволно куче: езикът навън
  if (S.head === 'dog') {
    const tg = clamp((E.smile - 0.45) / 0.25, 0, 1) * clamp((16 - open) / 8, 0, 1)
    if (tg > 0.02) dogTongue(ctx, my + open * 0.4, tg)
  }
  ctx.restore() // чертите на лицето
  if (S.head === 'dog') dogEars(ctx, st, S, t)
  headwear(ctx, st, S)
}

/* ---------- котарак и куче ---------- */

/**
 * Котешки уши: широки триъгълници върху темето, леко навън.
 * Мърдат: при изненада — изправени, при яд — прилепени назад, а от време на време потрепват.
 */
function catEars (ctx, st, face, E, t) {
  for (const s of [-1, 1]) {
    const twitch = Math.pow(Math.max(0, Math.sin(t * 0.9 + s * 1.7)), 40) * 0.22
    const angry = clamp(E.brow, 0, 0.5) * 1.1, alert = clamp(-E.browY / 16, 0, 1) * 0.14
    ctx.save()
    ctx.translate(s * 63, -92) // средата на основата — по ръба на главата
    ctx.rotate(s * (angry - alert + twitch))
    ctx.scale(s, 1)
    ctx.beginPath()
    ctx.moveTo(-36, -24)
    ctx.quadraticCurveTo(-8, -70, 26, -96)   // вътрешният ръб към върха
    ctx.quadraticCurveTo(34, -98, 36, -88)   // заоблен връх
    ctx.quadraticCurveTo(48, -30, 36, 28)    // външният ръб надолу
    ctx.closePath()
    ctx.fillStyle = face; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    // розовото вътре
    ctx.beginPath()
    ctx.moveTo(-18, -22)
    ctx.quadraticCurveTo(2, -56, 24, -76)
    ctx.quadraticCurveTo(32, -40, 26, 6)
    ctx.closePath()
    ctx.fillStyle = '#f2a0a8'; ctx.fill()
    // кичурче козина
    ctx.strokeStyle = shade(face, 0.25); ctx.lineWidth = 3; ctx.beginPath()
    ctx.moveTo(4, -30); ctx.lineTo(14, -50); ctx.moveTo(12, -20); ctx.lineTo(22, -40)
    ctx.stroke(); ctx.strokeStyle = OUT
    ctx.restore()
  }
}

/** Куче: светла муцуна и петно около окото (цветът на петното и ушите е „Коса“). */
function dogFace (ctx, st, S, face) {
  ctx.save()
  ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
  ctx.beginPath(); ctx.ellipse(-46, -14, 40, 36, -0.2, 0, TAU); ctx.fillStyle = S.hair; ctx.fill()
  ctx.restore()
  ctx.beginPath(); ctx.ellipse(0, 54, 74, 56, 0, 0, TAU)
  ctx.fillStyle = shade(face, 0.4); ctx.fill()
  ctx.lineWidth = 3; ctx.strokeStyle = shade(face, -0.15); ctx.stroke(); ctx.strokeStyle = OUT
  // точици по муцуната
  ctx.fillStyle = shade(face, -0.3)
  for (const s of [-1, 1]) for (const [x, y] of [[30, 46], [44, 52], [36, 60]]) { ctx.beginPath(); ctx.arc(s * x, y, 2.6, 0, TAU); ctx.fill() }
}

function dogNose (ctx) {
  ctx.beginPath()
  ctx.moveTo(-24, 20); ctx.quadraticCurveTo(0, 12, 24, 20); ctx.quadraticCurveTo(26, 34, 0, 42); ctx.quadraticCurveTo(-26, 34, -24, 20)
  ctx.fillStyle = '#17110f'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(-8, 21, 7, 3.5, -0.2, 0, TAU); ctx.fill()
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 42); ctx.lineTo(0, 56); ctx.stroke()
}

/** Кучешки език навън; len — колко е изваден (0…1), за да се показва и прибира плавно. */
function dogTongue (ctx, y, len = 1) {
  const L = 32 * len
  ctx.beginPath()
  ctx.moveTo(-15, y); ctx.lineTo(15, y)
  ctx.quadraticCurveTo(19, y + L * 0.94, 0, y + L); ctx.quadraticCurveTo(-19, y + L * 0.94, -15, y)
  ctx.fillStyle = '#ef6f86'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
  if (len > 0.5) { ctx.strokeStyle = '#c94d66'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, y + 4); ctx.lineTo(0, y + L * 0.56); ctx.stroke(); ctx.strokeStyle = OUT }
}

/** Клепнали уши отстрани на главата — люлеят се при движение и подскачат при хедбенг. */
function dogEars (ctx, st, S, t) {
  for (const s of [-1, 1]) {
    // люлеене и подскачане — огледално; наклонът на главата — еднакво за двете (висят надолу)
    const swing = Math.sin(t * 1.4 + s) * 0.035 + st.kick * 0.3 + clamp(Math.abs(st.headX) * 0.003, 0, 0.1) + (st.hair || 0) * 0.8 // + инерцията на главата
    ctx.save()
    ctx.translate(s * 80, -104)
    ctx.rotate(s * swing - st.tilt * 0.8)
    ctx.scale(s, 1)
    ctx.beginPath()
    ctx.moveTo(-26, -6)
    ctx.quadraticCurveTo(20, -30, 44, -2)
    ctx.quadraticCurveTo(66, 70, 54, 132)
    ctx.quadraticCurveTo(42, 162, 16, 146)
    ctx.quadraticCurveTo(-4, 120, 2, 60)
    ctx.quadraticCurveTo(4, 24, -26, -6)
    ctx.closePath()
    const g = ctx.createLinearGradient(0, -20, 0, 150)
    g.addColorStop(0, shade(S.hair, 0.12)); g.addColorStop(1, shade(S.hair, -0.2))
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.restore()
  }
}

/**
 * Око. o — колко е отворено по изражение (изненада > 1, присвито < 1).
 * lid — горният клепач (мигане, 0…1), low — долният (усмивка), lidCol — цветът на клепача.
 */
function eye (ctx, st, x, y, o, kind, lid = 0, lidCol = '', low = 0, wide = 1) {
  if (o < 0.15 || lid > 0.72) { // затворено (последната част от миганието — направо черта)
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 25, y); ctx.quadraticCurveTo(x, y + 7, x + 25, y); ctx.stroke()
    return
  }
  const ry = 19 * o
  ctx.save()
  ctx.beginPath(); ctx.ellipse(x, y, 25, ry, 0, 0, TAU); ctx.fillStyle = kind === 'slit' ? '#d6e85a' : '#fbf7f0'; ctx.fill(); ctx.clip()
  const ix = x + st.lookX * 9, iy = y + st.lookY * 6
  const pr = 6 * clamp(1.3 - wide * 0.3, 0.75, 1.1) // изненада → по-малки зеници
  if (kind === 'slit') {
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(ix, iy, 5 * pr / 6, 15, 0, 0, TAU); ctx.fill()
  } else {
    ctx.fillStyle = kind === 'pale' ? '#9fb4c4' : '#5a3b24'; ctx.beginPath(); ctx.arc(ix, iy, 12, 0, TAU); ctx.fill()
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ix, iy, pr, 0, TAU); ctx.fill()
  }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ix - 4, iy - 4, 3.5, 0, TAU); ctx.fill()
  if (lidCol && lid > 0.02) { // горният клепач слиза отгоре
    const ly = y - ry + 2 * ry * lid
    ctx.fillStyle = lidCol; ctx.fillRect(x - 27, y - ry - 2, 54, ly - y + ry + 2)
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 26, ly); ctx.quadraticCurveTo(x, ly + 6, x + 26, ly); ctx.stroke()
  }
  if (lidCol && low > 0.02) { // долният клепач се вдига (усмивка)
    const ly = y + ry - 2 * ry * low
    ctx.fillStyle = lidCol; ctx.fillRect(x - 27, ly, 54, y + ry - ly + 2)
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 26, ly + 2); ctx.quadraticCurveTo(x, ly - 5, x + 26, ly + 2); ctx.stroke()
  }
  ctx.restore()
  ctx.beginPath(); ctx.ellipse(x, y, 25, ry, 0, 0, TAU); ctx.lineWidth = 4.5; ctx.stroke()
}

/**
 * Уста. h — колко е отворена, w — половин ширина, smile — извивка (-1…1), my — височина,
 * lips — цвят на устните ('' — обикновен контур), round — „о“ (0…1), line — рисувай ли затворената черта.
 *
 * Затворената черта е граничният случай на отворената уста (h → 0): двете криви тръгват от една и съща
 * средна линия, така че при отваряне няма скок. Зъбите следват горната устна, езикът „расте“ от дъното.
 */
function mouth (ctx, h, w, smile, my, lips, round = 0, line = true, lineW = 0) {
  h = Math.max(0, h) * (1 + round * 0.18) // „о“ — малко по-висока
  const cy = my - smile * 9       // ъглите (при усмивка — нагоре)
  const mid = my + smile * 12     // средата на линията, където устните се допират
  const up = mid - h * 0.45, lo = mid + h * 1.25 // контролни точки на горната и долната устна
  const lw = lineW || (lips ? 8 : 5)
  if (h < 1.2) { // затворена — една черта
    if (!line) return
    ctx.lineWidth = lw; if (lips) ctx.strokeStyle = lips
    ctx.beginPath(); ctx.moveTo(-w, cy); ctx.quadraticCurveTo(0, mid, w, cy); ctx.stroke()
    ctx.strokeStyle = OUT
    return
  }
  const outline = () => {
    ctx.beginPath()
    ctx.moveTo(-w, cy)
    ctx.quadraticCurveTo(0, up, w, cy)
    ctx.quadraticCurveTo(0, lo, -w, cy)
    ctx.closePath()
  }
  outline()
  ctx.save(); ctx.fillStyle = '#3a0d12'; ctx.fill(); ctx.clip()
  if (h > 5) { // горни зъби: лента точно под горната устна
    const th = Math.min(h * 0.32, 11)
    ctx.beginPath()
    ctx.moveTo(-w, cy - 3); ctx.quadraticCurveTo(0, up - 3, w, cy - 3)
    ctx.lineTo(w, cy + th); ctx.quadraticCurveTo(0, up + th * 2, -w, cy + th)
    ctx.closePath(); ctx.fillStyle = '#f4f0e8'; ctx.fill()
  }
  // езикът — от дъното на устата нагоре (виждат се само горната му част)
  const bottom = (cy + lo) / 2
  ctx.beginPath(); ctx.ellipse(0, bottom + h * 0.05, w * 0.62 * (1 - round * 0.25), h * 0.42 + 2, 0, 0, TAU)
  ctx.fillStyle = '#d4545f'; ctx.fill()
  ctx.restore()
  outline() // контурът — на самата уста (а не на последния нарисуван път)
  ctx.lineWidth = lw; if (lips) ctx.strokeStyle = lips
  ctx.stroke(); ctx.strokeStyle = OUT
}

function beard (ctx, S, open) {
  const c = S.hair
  ctx.save()
  ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
  ctx.beginPath()
  ctx.moveTo(-112, 0); ctx.quadraticCurveTo(-100, 60, -60, 52); ctx.quadraticCurveTo(0, 40 + open * 0.2, 60, 52); ctx.quadraticCurveTo(100, 60, 112, 0)
  ctx.lineTo(112, 140); ctx.lineTo(-112, 140); ctx.closePath()
  ctx.fillStyle = c; ctx.fill()
  ctx.restore()
  // брадата слиза под брадичката и се движи с челюстта
  ctx.beginPath(); ctx.moveTo(-90, 80); ctx.quadraticCurveTo(-70, 175 + open * 0.6, 0, 190 + open * 0.8); ctx.quadraticCurveTo(70, 175 + open * 0.6, 90, 80)
  ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  // мустаци
  ctx.beginPath(); ctx.moveTo(-48, 58); ctx.quadraticCurveTo(0, 36, 48, 58); ctx.quadraticCurveTo(0, 50, -48, 58)
  ctx.fillStyle = shade(c, -0.1); ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
}

/* ---------- коса отзад ---------- */

function hairBack (ctx, st, S) {
  const c = S.hair
  if (S.style === 'long') { // дълга коса до раменете, люлее се при хедбенг
    ctx.save(); ctx.rotate(st.hair * 0.4)
    ctx.beginPath()
    ctx.moveTo(-120, -60); ctx.bezierCurveTo(-150, 60, -170, 200, -150, 330)
    ctx.lineTo(150, 330); ctx.bezierCurveTo(170, 200, 150, 60, 120, -60)
    ctx.bezierCurveTo(100, -170, -100, -170, -120, -60); ctx.closePath()
    ctx.fillStyle = shade(c, -0.15); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.restore()
  } else if (S.style === 'bob') {
    ctx.beginPath()
    ctx.moveTo(-128, -40); ctx.bezierCurveTo(-150, 60, -140, 120, -120, 140); ctx.lineTo(120, 140)
    ctx.bezierCurveTo(140, 120, 150, 60, 128, -40); ctx.bezierCurveTo(110, -175, -110, -175, -128, -40); ctx.closePath()
    ctx.fillStyle = shade(c, -0.15); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  } else if (S.style === 'afro') {
    ctx.beginPath()
    const n = 14
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU, r = 190 + (i % 2) * 14
      const x = Math.cos(a) * r, y = -40 + Math.sin(a) * r * 0.92
      if (i === 0) ctx.moveTo(x, y); else ctx.quadraticCurveTo(Math.cos(a - 0.22) * (r + 26), -40 + Math.sin(a - 0.22) * (r + 26) * 0.92, x, y)
    }
    ctx.closePath()
    ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  } else if (S.style === 'bun') {
    ctx.beginPath(); ctx.arc(0, -168, 52, 0, TAU); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  }
}

/* ---------- прически и шапки (отпред) ---------- */

function topCap (ctx, c, depth = -40) {
  // коса, покриваща темето до линията на челото
  ctx.beginPath()
  ctx.moveTo(-114, depth); ctx.bezierCurveTo(-120, -175, 120, -175, 114, depth)
  ctx.quadraticCurveTo(60, -78, 0, -86); ctx.quadraticCurveTo(-60, -78, -114, depth); ctx.closePath()
  ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
}

function headwear (ctx, st, S) {
  if (ANIMALS.includes(S.head)) return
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
  } else if (S.style === 'mohawk' || S.style === 'spikes') {
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 112, 132, 0, 0, TAU); ctx.clip()
    ctx.fillStyle = 'rgba(40,25,20,.22)'; ctx.fillRect(-120, -140, 240, 70); ctx.restore()
    const col = S.style === 'mohawk' ? S.acc : S.hair // ирокезът е в акцентния цвят (както досега)
    if (S.style === 'spikes') topCap(ctx, col, -30)
    ctx.save(); ctx.translate(0, -122); ctx.rotate(st.hair)
    ctx.beginPath(); ctx.moveTo(S.style === 'spikes' ? -100 : -26, S.style === 'spikes' ? 40 : 0)
    const n = S.style === 'spikes' ? 9 : 6, spread = S.style === 'spikes' ? 0.3 : 0.17
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * spread, len = (S.style === 'spikes' ? 96 : 112) - Math.abs(i - (n - 1) / 2) * 9
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len)
      if (i < n - 1) { const a2 = a + spread / 2; ctx.lineTo(Math.cos(a2) * 46, Math.sin(a2) * 46) }
    }
    ctx.lineTo(S.style === 'spikes' ? 100 : 26, S.style === 'spikes' ? 40 : 0); ctx.closePath()
    g = ctx.createLinearGradient(0, 0, 0, -115); g.addColorStop(0, shade(col, -0.25)); g.addColorStop(1, shade(col, 0.15))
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
  } else if (S.style === 'long' || S.style === 'bob' || S.style === 'bun' || S.style === 'afro') {
    topCap(ctx, S.hair, S.style === 'afro' ? -60 : -30)
    if (S.style === 'bob') { // бретон
      ctx.beginPath(); ctx.moveTo(-110, -40); ctx.quadraticCurveTo(0, -20, 110, -40); ctx.lineTo(100, -110); ctx.lineTo(-100, -110); ctx.closePath()
      ctx.fillStyle = S.hair; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    }
  } else if (S.style === 'cap') { // шапка с козирка
    ctx.beginPath(); ctx.moveTo(-118, -52); ctx.bezierCurveTo(-124, -178, 124, -178, 118, -52); ctx.closePath()
    g = ctx.createLinearGradient(0, -170, 0, -52); g.addColorStop(0, shade(S.acc, 0.12)); g.addColorStop(1, shade(S.acc, -0.15))
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.beginPath(); ctx.ellipse(18, -52, 138, 26, -0.04, Math.PI, TAU); ctx.lineTo(156, -46); ctx.quadraticCurveTo(20, -30, -120, -52)
    ctx.fillStyle = shade(S.acc, -0.3); ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    ctx.beginPath(); ctx.arc(0, -168, 8, 0, TAU); ctx.fillStyle = shade(S.acc, -0.3); ctx.fill()
  } else if (S.style === 'bald') { // отблясък на темето
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(-30, -100, 34, 14, -0.3, 0, TAU); ctx.fill()
  }
}

/* ---------- нечовешки глави ---------- */

function skullHead (ctx, st, S, open) {
  const E = st.exp
  // череп: по-широк горе, тясна челюст
  ctx.beginPath()
  ctx.moveTo(-118, -20); ctx.bezierCurveTo(-125, -175, 125, -175, 118, -20)
  ctx.bezierCurveTo(115, 40, 80, 60, 70, 70); ctx.lineTo(-70, 70); ctx.bezierCurveTo(-80, 60, -115, 40, -118, -20); ctx.closePath()
  let g = ctx.createRadialGradient(-30, -60, 10, 0, -20, 170)
  g.addColorStop(0, shade(BONE, 0.08)); g.addColorStop(1, shade(BONE, -0.2))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  // долна челюст — пада, когато говори
  const jy = 70 + open * 0.7
  ctx.beginPath(); ctx.moveTo(-74, jy - 6); ctx.lineTo(74, jy - 6); ctx.lineTo(62, jy + 48); ctx.quadraticCurveTo(0, jy + 66, -62, jy + 48); ctx.closePath()
  ctx.fillStyle = shade(BONE, -0.08); ctx.fill(); ctx.stroke()
  if (jy - 76 > 0) { ctx.fillStyle = '#120808'; ctx.fillRect(-60, 70, 120, jy - 76) } // отворено между челюстите
  // зъби горе и долу
  ctx.fillStyle = '#f6f1e6'; ctx.lineWidth = 3
  for (let i = -3; i <= 3; i++) {
    rr(ctx, i * 16 - 7, 52, 14, 20, 3); ctx.fill(); ctx.stroke()
    rr(ctx, i * 16 - 7, jy - 6, 14, 18, 3); ctx.fill(); ctx.stroke()
  }
  // орбити с малки светещи зеници
  const eo = clamp(E.eye * (1 - st.blink), 0.1, 1.3)
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 46, -24); ctx.rotate(s * E.brow * 0.6)
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 30 * Math.max(0.5, eo), 0, 0, TAU); ctx.fillStyle = '#100a0a'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
    if (eo > 0.25) { // зеницата: срещу завъртането на орбитата, за да гледат двете в една посока
      ctx.save(); ctx.rotate(-s * E.brow * 0.6)
      ctx.fillStyle = S.acc; ctx.beginPath(); ctx.arc(st.lookX * 10, st.lookY * 6, 7, 0, TAU); ctx.fill()
      ctx.restore()
    }
    ctx.restore()
  }
  // нос — обърнато сърце
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(-13, 34); ctx.quadraticCurveTo(0, 28, 13, 34); ctx.closePath()
  ctx.fillStyle = '#100a0a'; ctx.fill()
}

function robotHead (ctx, st, S, open, t) {
  const E = st.exp, m = S.skin
  // антена с мигаща светлинка
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -132); ctx.lineTo(0, -190); ctx.stroke()
  ctx.beginPath(); ctx.arc(0, -198, 14, 0, TAU)
  ctx.fillStyle = Math.sin(t * 5) > 0 ? S.acc : shade(S.acc, -0.5); ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
  // болтове вместо уши
  for (const s of [-1, 1]) { rr(ctx, s * 118 - 14, -30, 28, 60, 8); ctx.fillStyle = shade(m, -0.25); ctx.fill(); ctx.lineWidth = 5; ctx.stroke() }
  // кутия на главата
  rr(ctx, -112, -132, 224, 250, 40)
  const g = ctx.createLinearGradient(-112, -132, 112, 118)
  g.addColorStop(0, shade(m, 0.25)); g.addColorStop(0.5, m); g.addColorStop(1, shade(m, -0.3))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  ctx.fillStyle = 'rgba(0,0,0,.25)'; for (const [x, y] of [[-92, -112], [92, -112], [-92, 98], [92, 98]]) { ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill() }
  // екран с лицето
  rr(ctx, -86, -86, 172, 178, 26); ctx.fillStyle = '#0b1016'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
  ctx.save(); ctx.shadowColor = S.acc; ctx.shadowBlur = 18; ctx.fillStyle = S.acc
  const eo = clamp(E.eye * (1 - st.blink), 0.08, 1.3)
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 40 + st.lookX * 8, -22 + st.lookY * 5); ctx.rotate(-s * E.brow * 0.8)
    rr(ctx, -20, -16 * eo, 40, 32 * eo, 8); ctx.fill()
    ctx.restore()
  }
  // уста — еквалайзер, който следва гласа
  const bars = 7, bw = 12
  for (let i = 0; i < bars; i++) {
    const c = 1 - Math.abs(i - 3) / 4, hgt = 6 + open * (0.4 + c * 0.9) * (0.75 + 0.25 * Math.sin(t * 20 + i * 1.7)) + E.smile * c * 4
    ctx.fillRect(-46 + i * 14 - bw / 2 + 6, 46 - hgt / 2, bw - 2, hgt)
  }
  ctx.restore()
}

function alienHead (ctx, st, S, open) {
  const E = st.exp, face = S.skin
  // голяма глава като обърната капка
  ctx.beginPath()
  ctx.moveTo(0, 128); ctx.bezierCurveTo(-60, 120, -150, 20, -140, -60)
  ctx.bezierCurveTo(-130, -170, 130, -170, 140, -60); ctx.bezierCurveTo(150, 20, 60, 120, 0, 128); ctx.closePath()
  const g = ctx.createRadialGradient(-40, -70, 10, 0, -20, 190)
  g.addColorStop(0, shade(face, 0.2)); g.addColorStop(1, shade(face, -0.25))
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.stroke()
  // огромни черни очи с отблясък; мигат с клепач
  const eo = clamp(E.eye * (1 - st.blink), 0, 1.3)
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 54, -14); ctx.rotate(s * (0.5 + E.brow * 0.5))
    ctx.beginPath(); ctx.ellipse(0, 0, 50, 28 * Math.max(0.12, eo), 0, 0, TAU); ctx.fillStyle = '#07080a'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke()
    if (eo > 0.3) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(-12 + st.lookX * 8, -8, 12, 6, 0, 0, TAU); ctx.fill() }
    ctx.restore()
  }
  // малки ноздри и уста
  ctx.fillStyle = shade(face, -0.5)
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 7, 44, 3, 5, 0, 0, TAU); ctx.fill() }
  mouth(ctx, open * 0.7, 18 + st.wide * 8 + E.smile * 5, E.smile, 80, '')
}

/* ---------- за галерията ---------- */

/** Състояние за анимиран преглед (без звук): говори, мига, поглежда. */
// за тестовете
export const _draw = { mouth }

export function previewState (t, seed = 0) {
  const talk = Math.max(0, Math.sin(t * 11 + seed * 3) * Math.sin(t * 1.3 + seed)) * (Math.sin(t * 0.5 + seed) > -0.3 ? 1 : 0)
  const bt = (t + seed * 0.7) % 3.4
  return {
    mouth: talk * 0.8, wide: 0.5, round: 0, blink: bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0, kick: 0,
    lookX: Math.sin(t * 0.4 + seed) * 0.5, lookY: 0, yaw: Math.sin(t * 0.4 + seed - 0.4) * 0.3,
    headX: Math.sin(t * 0.6 + seed) * 3 + Math.sin(t * 0.4 + seed - 0.4) * 3, headY: talk * 4, bodyX: 0,
    tilt: Math.sin(t * 0.7 + seed) * 0.04, squash: 0, hair: Math.sin(t * 1.3) * 0.03, bodyY: 0,
    exp: { brow: 0, browY: 0, smile: 0.2 + 0.4 * Math.max(0, Math.sin(t * 0.3 + seed)), eye: 1, mouth: 0 }
  }
}

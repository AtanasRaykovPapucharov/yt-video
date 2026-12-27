// Снимки: истински снимки на плакатите отзад и голяма снимка, докато водещият е в ъгъла.
//
// При зареждане снимката се смалява (до 1600 px, JPEG) — пази се в епизода и в облака като звука.
// S.photos[i] / S.pipPhoto са id-та на снимки; самите снимки са тук.
import { S, ui } from './settings.js'

const MAX = 1600
const images = {} // id → { blob, name, url, img (canvas | ImageBitmap), xerox (canvas) }
let n = 0

export const getImages = () => images
export const isImage = f => !!f && ((f.type || '').startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name || ''))

async function decode (blob) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob) } catch { /* по-долу */ }
  }
  return new Promise((resolve, reject) => {
    const im = new Image(), url = URL.createObjectURL(blob)
    im.onload = () => { URL.revokeObjectURL(url); resolve(im) }
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')) }
    im.src = url
  })
}

/** Смалява голяма снимка (снимките от телефон са по 5–10 MB). */
async function shrink (file) {
  const src = await decode(file)
  const w = src.width, h = src.height, s = Math.min(1, MAX / Math.max(w, h))
  if (s === 1 && /jpe?g|webp/.test(file.type) && file.size < 1.5e6) return file
  const c = document.createElement('canvas')
  c.width = Math.round(w * s); c.height = Math.round(h * s)
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height)
  const blob = await new Promise(resolve => c.toBlob(resolve, 'image/jpeg', 0.85))
  return blob || file
}

/** Записва снимка (вече смалена или от запазен епизод). */
export function registerImage (blob, name = blob?.name || 'photo', id) {
  const key = id || 'i' + Date.now().toString(36) + (n++).toString(36)
  if (images[key]?.blob === blob) return key
  if (images[key]) URL.revokeObjectURL(images[key].url)
  images[key] = { blob, name, url: URL.createObjectURL(blob), img: null, xerox: null }
  decode(blob).then(img => {
    if (images[key]?.blob !== blob) return
    images[key].img = img
    ui.imgVer++
  }).catch(() => { delete images[key]; ui.imgVer++ })
  return key
}

/** Нова снимка от файл → id (или '' при грешка). */
export async function addImage (file) {
  try {
    const blob = await shrink(file)
    return registerImage(blob, file.name || 'photo')
  } catch {
    return ''
  }
}

/** Сложи снимки в празните плакати (по реда им). Връща колко са сложени. */
export async function fillPosters (files, slots = S.photos.length) {
  let put = 0
  for (const f of files) {
    const i = S.photos.findIndex((p, j) => j < slots && !p)
    if (i < 0) break
    const id = await addImage(f)
    if (id) { S.photos[i] = id; put++ }
  }
  return put
}

/**
 * Готовата за рисуване снимка: canvas / ImageBitmap или null (още се зарежда / липсва).
 * xerox — черно-бяла с висок контраст, като фотокопие на плакат.
 */
export function imageFor (id, xerox = false) {
  const im = id && images[id]
  if (!im?.img) return null
  if (!xerox) return im.img
  if (!im.xerox) im.xerox = toXerox(im.img)
  return im.xerox
}

function toXerox (src) {
  const s = Math.min(1, 900 / Math.max(src.width, src.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s))
  const g = c.getContext('2d')
  if (!g) return src
  g.drawImage(src, 0, 0, c.width, c.height)
  try {
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data
    for (let i = 0; i < p.length; i += 4) {
      const y = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]
      // контраст + леко зърно на тонера
      const v = Math.max(0, Math.min(255, (y - 128) * 2.1 + 140 + (Math.random() - 0.5) * 28))
      p[i] = p[i + 1] = p[i + 2] = v
    }
    g.putImageData(d, 0, 0)
  } catch { /* защитен canvas — оставяме цветната */ }
  return c
}

/** Снимките, които се ползват в епизода. */
export function usedImages () {
  const s = new Set(S.photos.filter(Boolean))
  if (S.pipPhoto) s.add(S.pipPhoto)
  // кукли от снимка и снимки в кадъра
  for (const look of [S.host, S.guest, ...S.more.map(m => m?.look)]) if (look?.photo?.img) s.add(look.photo.img)
  for (const m of S.media || []) if (m.kind === 'image') s.add(m.file)
  return s
}

/** Нов/отворен епизод. keep — id-та на снимки, които остават (напр. лицето на кукла от снимка). */
export function clearImages (keep = new Set()) {
  for (const k of Object.keys(images)) {
    if (keep.has(k)) continue
    URL.revokeObjectURL(images[k].url); delete images[k]
  }
  ui.imgVer++
}

/** Снимките на куклите от снимка (минават в новия епизод заедно с визията). */
export function lookImages (looks) {
  return new Set(looks.map(l => l?.photo?.img).filter(Boolean))
}

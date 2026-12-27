// Елементите на кадъра: име, видимост, местене. Ползват ги редакторът върху сцената и панелът „Кадър“.
import { Notify } from 'quasar'
import { S, cast } from './settings.js'
import { tfNow, setTfNow } from './performance.js'
import { removeMedia } from './media.js'
import { t } from '@/i18n/index.js'

/** Име на елемент за хората (logo, neon, lower, host, guest, p3, p4, media:…). */
export function elName (id) {
  if (!id) return ''
  if (id.startsWith('media:')) {
    const m = S.media.find(x => 'media:' + x.id === id)
    return m ? t(m.kind === 'video' ? 'media.video' : 'media.image') + ' · ' + t('media.slot.' + m.slot) : ''
  }
  const list = cast(), c = list.find(x => x.id === id)
  if (c) return id === 'host' ? t('track.hostCap') : c.name || (id === 'guest' ? t('track.guestCap') : t('pp.puppetN', { n: list.indexOf(c) + 1 }))
  return t('el.' + id)
}

// кой ключ в S.show пали/гаси елемента
const SHOW_KEY = { logo: 'channel', neon: 'wall', lower: 'lower' }

export function isElementVisible (id) {
  if (id.startsWith('media:')) return S.media.find(x => 'media:' + x.id === id)?.show !== false
  return S.show[SHOW_KEY[id] || id] !== false
}

export function setElementVisible (id, on) {
  if (id.startsWith('media:')) {
    const m = S.media.find(x => 'media:' + x.id === id)
    if (m) m.show = !!on
    return
  }
  S.show[SHOW_KEY[id] || id] = !!on
}

/** Премества избрания елемент с dx, dy (дял от кадъра). */
export function nudgeElement (id, dx, dy) {
  const tf = tfNow(id)
  setTfNow(id, { ...tf, dx: +(tf.dx + dx).toFixed(4), dy: +(tf.dy + dy).toFixed(4) })
}

/** Мащаб на елемента × f (0,2…4). */
export function scaleElement (id, f) {
  const tf = tfNow(id)
  setTfNow(id, { ...tf, s: +Math.min(4, Math.max(0.2, tf.s * f)).toFixed(3) })
}

/** Маха снимка/видео от кадъра и предлага „Върни“. */
export function removeMediaUndo (mediaId) {
  const i = S.media.findIndex(m => m.id === mediaId)
  if (i < 0) return
  const item = S.media[i], tf = S.tf['media:' + mediaId]
  removeMedia(mediaId)
  Notify.create({
    message: t(item.kind === 'video' ? 'media.removed.video' : 'media.removed.image'), color: 'grey-9', position: 'top', timeout: 5000,
    actions: [{ label: t('el.undo'), color: 'primary', handler: () => { S.media.splice(Math.min(i, S.media.length), 0, item); if (tf) S.tf['media:' + mediaId] = tf } }]
  })
}

/** Скрива елемента и предлага „Покажи“ (за да не се загуби, ако е скрит без да искаш). */
export function hideElement (id) {
  setElementVisible(id, false)
  Notify.create({
    message: t('el.hidden', { el: elName(id) }), color: 'grey-9', position: 'top', timeout: 5000,
    actions: [{ label: t('el.showAgain'), color: 'primary', handler: () => setElementVisible(id, true) }]
  })
}

export const isMoved = id => {
  const tf = S.tf[id]
  return !!tf && (Math.abs(tf.dx || 0) > 1e-4 || Math.abs(tf.dy || 0) > 1e-4 || Math.abs((tf.s ?? 1) - 1) > 1e-3)
}

export function resetAllTransforms () {
  for (const k of Object.keys(S.tf)) delete S.tf[k]
}

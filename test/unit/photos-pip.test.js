// Снимки на плакатите, водещият в ъгъла, отметките на надписите.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { S, ui, DEFAULTS } from '@/host/settings.js'
import * as photos from '@/host/photos.js'
import { pipBox, setSize } from '@/host/renderer.js'
import { setEvents, stateAt, syncTo } from '@/host/performance.js'
import { act, resetLive } from '@/host/actions.js'

const jpg = (name = 'grupa.jpg') => new File([new Uint8Array(2000)], name, { type: 'image/jpeg' })
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(() => {
  globalThis.createImageBitmap = vi.fn(async () => ({ width: 400, height: 300 }))
  photos.clearImages()
  S.photos = ['', '', '', '', '']
  S.pipPhoto = ''
  S.show = { ...DEFAULTS.show }
  S.pip = false
  S.pipCorner = 'br'
  S.pipSize = 0.42
  S.fmt = 'h'
  setEvents([])
})

describe('снимки', () => {
  it('разпознава снимки по тип и по разширение', () => {
    expect(photos.isImage(jpg())).toBe(true)
    expect(photos.isImage(new File([''], 'IMG_2041.HEIC'))).toBe(true)
    expect(photos.isImage(new File([''], 'glas.wav', { type: 'audio/wav' }))).toBe(false)
  })

  it('„няколко наведнъж“ попълва само празните плакати, по реда им', async () => {
    S.photos[1] = 'zaeto'
    const n = await photos.fillPosters([jpg('a.jpg'), jpg('b.jpg'), jpg('c.jpg')], 4)
    expect(n).toBe(3)
    expect(S.photos[1]).toBe('zaeto')
    expect(S.photos.slice(0, 4).every(Boolean)).toBe(true)
    expect(S.photos[4]).toBe('')                       // при 4 плаката (Shorts) петият не се пипа
    const names = [0, 2, 3].map(i => photos.getImages()[S.photos[i]].name)
    expect(names).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  })

  it('снимката става готова за рисуване, когато се прочете; ксерокс без canvas — оригиналът', async () => {
    const id = await photos.addImage(jpg())
    expect(photos.imageFor(id)).toBeNull()
    const v = ui.imgVer
    await flush()
    expect(ui.imgVer).toBe(v + 1)
    expect(photos.imageFor(id)).toMatchObject({ width: 400 })
    expect(photos.imageFor(id, true)).toMatchObject({ width: 400 })
  })

  it('ползваните снимки: плакатите и голямата снимка', async () => {
    S.photos[2] = 'a'; S.pipPhoto = 'b'
    expect([...photos.usedImages()].sort()).toEqual(['a', 'b'])
  })
})

describe('водещият в ъгъла', () => {
  // кадър 1920×1080, k = 1.5
  it('рамката е в избрания ъгъл и не излиза от кадъра', () => {
    for (const c of ['tl', 'tr', 'bl', 'br']) {
      S.pipCorner = c
      const b = pipBox()
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w).toBeLessThanOrEqual(1920)
      expect(b.y + b.h).toBeLessThanOrEqual(1080)
      expect(b.x + b.w / 2 < 960).toBe(c[1] === 'l')
      expect(b.y + b.h / 2 < 540).toBe(c[0] === 't')
    }
  })

  it('при Shorts рамката вдясно не влиза в колоната с бутоните на YouTube', () => {
    S.fmt = 'v'
    setSize()
    S.pipCorner = 'br'
    const b = pipBox()
    expect(b.x + b.w).toBeLessThanOrEqual(1080 * 0.84)
    expect(b.y + b.h).toBeLessThanOrEqual(1920 * 0.8 + 1)
    S.fmt = 'h'
    setSize()
  })

  it('размерът мени височината; горе вляво слиза под името на канала (ако се вижда)', () => {
    S.pipSize = 0.3; const small = pipBox().h
    S.pipSize = 0.6; expect(pipBox().h).toBeCloseTo(small * 2)
    S.pipCorner = 'tl'
    const withLogo = pipBox().y
    S.show.channel = false
    expect(pipBox().y).toBeLessThan(withLogo)
  })

  it('P превключва; маркерите от дубъл го движат по лентата', () => {
    resetLive()
    expect(ui.pip).toBe(false)
    act('pip')
    expect(ui.pip).toBe(true)
    act('pip')
    setEvents([{ t: 5, type: 'pip', v: true }, { t: 9, type: 'pip', v: false }])
    expect(stateAt(6).pip).toBe(true)
    expect(stateAt(10).pip).toBe(false)
    S.pip = true                         // „в ъгъла от началото“
    expect(stateAt(1).pip).toBe(true)
    syncTo(7)
    expect(ui.pip).toBe(true)
  })
})

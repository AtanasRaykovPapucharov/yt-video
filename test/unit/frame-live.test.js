// Кадърът (елементи, местене, снимки/видео), промени във времето и режимът „На живо“.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'

// управляем „пулт“ за пътечката „Кукловод“
const clock = vi.hoisted(() => ({ playing: false, pos: 0, handlers: [] }))
vi.mock('@/host/mixer.js', async orig => {
  const real = await orig()
  return {
    ...real,
    isPlaying: () => clock.playing,
    position: () => clock.pos,
    onPlayState: fn => { clock.handlers.push(fn); return () => {} }
  }
})

const { S, P, ui, DEFAULTS, cast, visibleCast, addPuppet } = await import('@/host/settings.js')
const perf = await import('@/host/performance.js')
const el = await import('@/host/elements.js')
const media = await import('@/host/media.js')

const play = (at = clock.pos) => { clock.pos = at; clock.playing = true; clock.handlers.forEach(f => f(true)) }
const stop = () => { clock.playing = false; clock.handlers.forEach(f => f(false)) }

beforeEach(() => {
  if (ui.take) perf.toggleTake()
  stop()
  clock.pos = 0
  perf.setEvents([])
  ui.mode = 'build'
  ui.edit = false
  ui.elSel = ''
  for (const id in ui.live.on) ui.live.on[id] = false
  S.tf = {}
  S.media = []
  S.show = JSON.parse(JSON.stringify(DEFAULTS.show))
  S.more = [null, null]
  S.scene = 'auto'
  S.bg = 'basement'
})

describe('елементи на кадъра', () => {
  it('лого, неон и лента се палят от своите полета', () => {
    el.setElementVisible('logo', false)
    el.setElementVisible('neon', false)
    el.setElementVisible('lower', false)
    expect([S.show.channel, S.show.wall, S.show.lower]).toEqual([false, false, false])
    expect(el.isElementVisible('logo')).toBe(false)
    el.setElementVisible('host', false)
    expect(S.show.host).toBe(false)
    el.setElementVisible('logo', true)
    expect(S.show.channel).toBe(true)
  })

  it('местене със стрелки, „преместен ли е“, връщане на всички', () => {
    expect(el.isMoved('logo')).toBe(false)
    el.nudgeElement('logo', 0.01, -0.05)
    expect(S.tf.logo).toEqual({ dx: 0.01, dy: -0.05, s: 1 })
    expect(el.isMoved('logo')).toBe(true)
    S.tf.host = { dx: 0, dy: 0, s: 0.5 }
    expect(el.isMoved('host')).toBe(true)
    el.resetAllTransforms()
    expect(S.tf).toEqual({})
  })

  it('имена за хората', () => {
    expect(el.elName('logo')).toBe('Лого на канала')
    expect(el.elName('host')).toBe('Водещ')
    expect(el.elName('guest')).toBe(S.guestName)
    addPuppet(S.host)
    expect(el.elName('p3')).toBe('Кукла 3')
  })
})

describe('скриване и махане с „Върни“', () => {
  it('скритият елемент се показва пак от известието', async () => {
    const { Notify } = await import('quasar')
    const spy = vi.spyOn(Notify, 'create')
    el.hideElement('neon')
    expect(S.show.wall).toBe(false)
    spy.mock.calls.at(-1)[0].actions[0].handler()
    expect(S.show.wall).toBe(true)
    const m = await media.addMedia(new File(['x'], 'v.webm', { type: 'video/webm' }), 'tl')
    S.tf['media:' + m.id] = { dx: 0.1, dy: 0, s: 1 }
    el.removeMediaUndo(m.id)
    expect(S.media).toEqual([])
    spy.mock.calls.at(-1)[0].actions[0].handler()
    expect(S.media.map(x => x.id)).toEqual([m.id])
    expect(S.tf['media:' + m.id].dx).toBe(0.1)
    spy.mockRestore()
  })
})

describe('снимки и видео в кадъра', () => {
  it('видео в ъгъл: влиза в S.media, ползва се в епизода, маха се', async () => {
    const f = new File([new Uint8Array([1, 2, 3])], 'band.webm', { type: 'video/webm' })
    expect(media.isMedia(f)).toBe(true)
    const m = await media.addMedia(f, 'br')
    expect(m).toMatchObject({ kind: 'video', slot: 'br', frame: true, show: true })
    expect(S.media).toHaveLength(1)
    expect(media.usedVideos().has(m.file)).toBe(true)
    expect(media.mediaSource(m)).toBe(null) // още не е заредено
    ui.elSel = 'media:' + m.id
    media.removeMedia(m.id)
    expect(S.media).toEqual([])
    expect(ui.elSel).toBe('')
  })

  it('фон: без рамка, леко потъмнен; друго не се приема', async () => {
    const m = await media.addMedia(new File(['x'], 'loop.mp4', { type: 'video/mp4' }), 'bg')
    expect(m).toMatchObject({ slot: 'bg', frame: false, dim: 0.25, size: 1 })
    expect(await media.addMedia(new File(['x'], 'song.mp3', { type: 'audio/mpeg' }), 'bg')).toBe(null)
  })

  it('елементът е видим/скрит и през общите функции', async () => {
    const m = await media.addMedia(new File(['x'], 'a.webm', { type: 'video/webm' }), 'tl')
    el.setElementVisible('media:' + m.id, false)
    expect(S.media[0].show).toBe(false)
    expect(el.isElementVisible('media:' + m.id)).toBe(false)
    expect(el.elName('media:' + m.id)).toBe('Видео · Горе вляво')
  })
})

describe('промени на кадъра във времето', () => {
  it('по време на дубъл промяната става маркер, а началото на епизода остава', async () => {
    perf.toggleTake()
    play(1)
    clock.pos = 2
    S.bg = 'stage'
    await nextTick()
    clock.pos = 3
    S.tf.logo = { dx: 0.2, dy: 0, s: 1 }
    await nextTick()
    stop()
    perf.toggleTake()
    const sets = perf.getEvents().filter(e => e.type === 'set')
    expect(sets.map(e => `${e.t}:${e.who}`)).toEqual(['2:bg', '3:tf.logo'])
    // началото е като преди дубъла
    expect(S.bg).toBe('basement')
    expect(S.tf.logo).toBeUndefined()
    // изгледът във времето
    expect(perf.viewAt(1).bg).toBe('basement')
    expect(perf.viewAt(2.5).bg).toBe('stage')
    expect(perf.viewAt(2.5).tf.logo).toBeUndefined()
    expect(perf.viewAt(4).tf.logo).toEqual({ dx: 0.2, dy: 0, s: 1 })
  })

  it('влачене: най-много 25 стойности в секунда за пътя', async () => {
    perf.toggleTake()
    play(0)
    S.tf.logo = { dx: 0, dy: 0, s: 1 }
    await nextTick()
    for (let i = 1; i <= 20; i++) { clock.pos = i * 0.01; S.tf.logo.dx = i / 100; await nextTick() }
    stop()
    perf.toggleTake()
    const dx = perf.getEvents().filter(e => e.who === 'tf.logo.dx')
    expect(dx.length).toBeLessThanOrEqual(6)
    expect(dx.at(-1).v).toBe(0.2) // последната стойност е запазена
  })

  it('без дубъл промените са просто настройки', async () => {
    play(1)
    S.bg = 'dark'
    await nextTick()
    stop()
    expect(perf.getEvents()).toEqual([])
    expect(S.bg).toBe('dark')
  })

  it('setPath с undefined маха стойността (и празния обект в tf)', () => {
    const o = { tf: { logo: { dx: 1 } }, bg: 'x' }
    perf.setPath(o, 'tf.logo.dx', undefined)
    expect(o.tf).toEqual({})
    perf.setPath(o, 'tf.lower', undefined)
    expect(o).toEqual({ tf: {}, bg: 'x' })
  })

  it('дубъл на живо: свой часовник, маркерите са по лентата на епизода', async () => {
    let t = 10
    perf.beginLiveTake(() => t)
    perf.perform('exp', 'smile', 'host')
    t = 12
    S.wall = 'НА ЖИВО'
    await nextTick()
    perf.endLiveTake(true)
    expect(perf.getEvents().map(e => `${e.t}:${e.type}`)).toEqual(['10:exp', '12:set'])
    expect(S.wall).toBe(DEFAULTS.wall)
    // без запазване — нищо не остава, кадърът е както е
    perf.setEvents([])
    perf.beginLiveTake(() => 1)
    S.wall = 'СИ ОСТАВА'
    await nextTick()
    perf.endLiveTake(false)
    expect(perf.getEvents()).toEqual([])
    expect(S.wall).toBe('СИ ОСТАВА')
    S.wall = DEFAULTS.wall
  })

  it('редакция след промяна във времето поправя промяната (иначе не би се видяла)', async () => {
    perf.toggleTake()
    play(0)
    clock.pos = 2
    S.tf.logo = { dx: 0.1, dy: 0, s: 1 }
    await nextTick()
    stop()
    perf.toggleTake()
    expect(S.tf.logo).toBeUndefined()
    // преди маркера — началото на епизода
    clock.pos = 1
    el.nudgeElement('logo', 0.05, 0)
    expect(S.tf.logo).toEqual({ dx: 0.05, dy: 0, s: 1 })
    // след маркера — поправя маркера, а не началото
    clock.pos = 3
    expect(perf.tfNow('logo').dx).toBe(0.1)
    el.nudgeElement('logo', 0.05, 0)
    expect(perf.tfNow('logo')).toEqual({ dx: 0.15, dy: 0, s: 1 })
    expect(S.tf.logo.dx).toBe(0.05)
    el.scaleElement('logo', 2)
    expect(perf.viewAt(3).tf.logo.s).toBe(2)
    expect(perf.viewAt(1).tf.logo.s).toBe(1)
    perf.setTfNow('logo', null)
    expect(perf.tfNow('logo')).toEqual({ dx: 0, dy: 0, s: 1 })
  })

  it('на живо изгледът е самите настройки', () => {
    perf.setEvents([{ t: 0, type: 'set', who: 'bg', v: 'green' }])
    expect(perf.viewAt(1).bg).toBe('green')
    ui.mode = 'live'
    expect(perf.viewAt(1)).toBe(S)
  })
})

describe('кой е в кадъра на живо', () => {
  it('„авто“: водещият + всеки с включен микрофон', () => {
    ui.mode = 'live'
    expect(visibleCast().map(c => c.id)).toEqual(['host'])
    ui.live.on.guest = true
    expect(visibleCast().map(c => c.id)).toEqual(['host', 'guest'])
    addPuppet(S.host)
    S.scene = 'auto'
    ui.live.on.p3 = true
    expect(visibleCast().map(c => c.id)).toEqual(['host', 'guest', 'p3'])
    expect(cast()).toHaveLength(3)
  })

  it('режимът се помни', () => {
    expect(['build', 'live']).toContain(P.mode)
  })
})

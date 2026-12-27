// Действия на кукловода и клавиши.
import { describe, it, expect, beforeEach, vi } from 'vitest'

const calls = vi.hoisted(() => [])
vi.mock('@/host/mixer.js', () => ({
  togglePlay: () => calls.push('play'),
  seek: t => calls.push('seek:' + t),
  position: () => 10,
  isPlaying: () => false,
  onPlayState: () => () => {}
}))

const { act, setPuppet, ACTIONS } = await import('@/host/actions.js')
const { installKeys } = await import('@/host/keys.js')
const { ui, S } = await import('@/host/settings.js')
const perf = await import('@/host/performance.js')
const C = await import('@/host/clips.js')

let removeKeys
beforeEach(() => {
  calls.length = 0
  S.scene = 'solo'
  Object.assign(ui, { puppet: 'host', exp: { host: 'calm', guest: 'calm' }, gaze: 'auto', hb: false, lower: true, recording: false, countdown: 0, settings: false })
  perf.setEvents([])
  removeKeys?.()
  removeKeys = installKeys()
})
const key = (code, opts = {}, target = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { code, key: opts.key || '', bubbles: true, cancelable: true, ...opts }))

describe('act', () => {
  it('изражението отива на водещия при соло, дори ако е избран гостът', () => {
    ui.puppet = 'guest'
    act('exp:smile')
    expect(ui.exp).toEqual({ host: 'smile', guest: 'calm' })
  })

  it('при интервю — на избраната кукла; гостът не се избира при соло', () => {
    setPuppet('guest')
    expect(ui.puppet).toBe('host')
    S.scene = 'duo'
    setPuppet('guest')
    act('exp:angry')
    expect(ui.exp.guest).toBe('angry')
  })

  it('поглед: следващ се върти; хедбенг и лента се превключват', () => {
    act('gaze:cycle'); expect(ui.gaze).toBe('camera')
    act('gaze:cycle'); expect(ui.gaze).toBe('partner')
    act('gaze:cycle'); expect(ui.gaze).toBe('auto')
    act('hb'); expect(ui.hb).toBe(true)
    act('lower'); expect(ui.lower).toBe(false)
  })

  it('по време на запис пускане и скок не работят', () => {
    ui.recording = true
    act('play'); act('home')
    expect(calls).toEqual([])
    ui.recording = false
    act('play'); act('home'); act('back')
    expect(calls).toEqual(['play', 'seek:0', 'seek:8'])
  })

  it('всяко действие има ключ за клавиш', () => {
    for (const a of ACTIONS) expect(a.key).toBeTruthy()
  })
})

describe('клавиши', () => {
  it('1–4, Q, G, H, L, R работят по физически клавиш (и на БДС подредба)', () => {
    S.scene = 'duo'
    key('Digit2', { key: 'ш' })
    expect(ui.exp.host).toBe('smile')
    key('KeyQ'); key('Digit4')
    expect(ui.exp.guest).toBe('angry')
    key('KeyG'); expect(ui.gaze).toBe('camera')
    key('KeyH'); expect(ui.hb).toBe(true)
    key('KeyL'); expect(ui.lower).toBe(false)
    key('KeyR'); expect(ui.take).toBe(true)
    key('KeyR'); expect(ui.take).toBe(false)
  })

  it('докато пишеш в поле — нищо', () => {
    const input = document.createElement('input')
    document.body.appendChild(input)
    key('Digit3', {}, input)
    expect(ui.exp.host).toBe('calm')
    input.remove()
  })

  it('интервал пуска, но не и когато фокусът е на бутон', () => {
    key('Space'); expect(calls).toEqual(['play'])
    const b = document.createElement('button'); document.body.appendChild(b)
    key('Space', {}, b); expect(calls).toEqual(['play'])
    b.remove()
  })

  it('Ctrl+Z / Ctrl+Shift+Z отменят и повтарят', () => {
    perf.setEvents([{ t: 1, type: 'hb', v: true }])
    perf.removeEvent(perf.getEvents()[0].id)
    key('KeyZ', { ctrlKey: true })
    expect(perf.getEvents()).toHaveLength(1)
    key('KeyZ', { ctrlKey: true, shiftKey: true })
    expect(perf.getEvents()).toHaveLength(0)
  })

  it('Esc затваря настройките; ? отваря помощта', () => {
    ui.settings = true
    key('Escape'); expect(ui.settings).toBe(false)
    key('Slash', { key: '?', shiftKey: true }); expect(ui.dlg.help).toBe(true)
    ui.dlg.help = false
  })

  it('S, Delete, , и .: монтаж с клавиатурата; Shift + , . — с 1 сек само за това натискане', () => {
    S.tracks.narr = []
    C.fileDur.f = 60
    const c = C.addClip('narr', 'f', 20, 2)
    ui.sel = c.id
    key('Period'); expect(S.tracks.narr[0].start).toBe(2.1)
    key('Comma', { shiftKey: true }); expect(S.tracks.narr[0].start).toBe(1.1)
    act('nudgeR')                                 // от MIDI/геймпад — винаги 0,1 сек
    expect(S.tracks.narr[0].start).toBe(1.2)
    key('KeyS')                                   // позицията е 10 → разделя избрания клип
    expect(S.tracks.narr.map(x => x.start)).toEqual([1.2, 10])
    key('Delete')
    expect(S.tracks.narr).toHaveLength(1)
    S.tracks.narr = []
  })

  it('всяко действие в списъка (и за MIDI) прави нещо', () => {
    // помощта и MIDI ползват ACTIONS — там не бива да има „действие“, което не прави нищо
    S.tracks.narr = []
    C.fileDur.f = 60
    const snap = () => JSON.stringify([ui, S.tracks, perf.getEvents(), calls])
    for (const a of ACTIONS) {
      S.scene = 'duo'
      const c = C.addClip('narr', 'f', 20, 2)
      ui.sel = c.id
      // начално състояние, различно от това, което действието задава
      const other = all => all.find(x => !a.id.endsWith(':' + x)) // не това, което действието задава
      const e = other(['calm', 'angry'])
      ui.exp = { host: e, guest: e }
      ui.gaze = other(['cam', 'auto'])
      ui.tl = { from: 5, len: 10, fit: false }
      if (a.id === 'undo' || a.id === 'redo') C.nudge(c.id, 0.1)
      if (a.id === 'redo') act('undo')
      const before = snap()
      act(a.id)
      expect(snap(), a.id).not.toBe(before)
      S.tracks.narr = []
      Object.assign(ui, { take: false, settings: false, dlg: { ...ui.dlg, help: false } })
    }
  })
})

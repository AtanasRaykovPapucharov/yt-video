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
})

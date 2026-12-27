// Режим „На живо“: микрофони, запис с пауза, гласът и действията влизат в епизода.
import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/host/renderer.js', () => ({
  getCanvas: () => ({ captureStream: () => ({ getVideoTracks: () => [] }) }),
  getSize: () => ({ W: 1920, H: 1080 })
}))

// микрофон и MediaRecorder на ужким
const log = vi.hoisted(() => [])
class FakeTrack { stop () { log.push('track-stop') } }
const fakeStream = () => ({ getTracks: () => [new FakeTrack()], getAudioTracks: () => [] })
class FakeRecorder {
  static isTypeSupported (m) { return m.startsWith('audio/webm') || m.startsWith('video/webm') }
  constructor (stream, opts = {}) { this.mimeType = opts.mimeType || 'video/webm'; this.state = 'inactive' }
  start () { this.state = 'recording' }
  pause () { this.state = 'paused' }
  resume () { this.state = 'recording' }
  stop () {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) })
    queueMicrotask(() => this.onstop?.())
  }
}
globalThis.MediaRecorder = window.MediaRecorder = FakeRecorder
globalThis.MediaStream = window.MediaStream = class { constructor (t) { this.t = t } }
HTMLCanvasElement.prototype.captureStream = () => ({ getVideoTracks: () => [] })
Object.defineProperty(navigator, 'mediaDevices', {
  configurable: true,
  value: {
    getUserMedia: vi.fn(async () => fakeStream()),
    enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'usb', label: 'USB микрофон' }, { kind: 'videoinput', deviceId: 'cam', label: 'cam' }]
  }
})

const { S, P, ui, PUPPET_IDS } = await import('@/host/settings.js')
const live = await import('@/host/live.js')
const perf = await import('@/host/performance.js')
const { act } = await import('@/host/actions.js')
const { clearAll } = await import('@/host/mixer.js')

const flush = () => new Promise(r => setTimeout(r, 0))
async function countdown () {
  vi.useFakeTimers()
  live.toggleLiveRec()
  await vi.advanceTimersByTimeAsync(2500)
  vi.useRealTimers()
}

beforeEach(async () => {
  if (ui.live.rec) await live.stopLive()
  for (const id of PUPPET_IDS) live.stopMic(id)
  live.setMode('build')
  clearAll()
  perf.setEvents([])
  ui.outUrl = ''
  P.liveKeep = true
  P.liveMusic = false
  P.mics = { host: '', guest: 'off', p3: 'off', p4: 'off' }
  log.length = 0
})

describe('режим', () => {
  it('смяната се помни; към монтаж микрофоните се изключват', async () => {
    live.setMode('live')
    expect(ui.mode).toBe('live')
    expect(P.mode).toBe('live')
    await live.startMic('host')
    expect(ui.live.on.host).toBe(true)
    live.setMode('build')
    expect(ui.live.on.host).toBe(false)
    expect(log).toContain('track-stop')
  })

  it('„Запиши на живо“ от пътечка: режим „На живо“ с микрофона на тази кукла', async () => {
    await live.goLive('intv')
    expect(ui.mode).toBe('live')
    expect(ui.live.on.guest).toBe(true)
    expect(P.mics.guest).toBe('')
  })

  it('списъкът с микрофони (само входове за звук)', async () => {
    await live.refreshDevices()
    expect(ui.live.devices).toEqual([{ id: 'usb', label: 'USB микрофон' }])
  })
})

describe('запис на живо', () => {
  it('без включен микрофон — включва този на водещия и започва след 3-2-1', async () => {
    live.setMode('live')
    vi.useFakeTimers()
    live.toggleLiveRec()
    await vi.advanceTimersByTimeAsync(10)
    expect(ui.live.on.host).toBe(true)
    expect(ui.countdown).toBe(3)
    await vi.advanceTimersByTimeAsync(2500)
    vi.useRealTimers()
    expect(ui.live.rec).toBe(true)
    expect(ui.recording).toBe(true)
    await live.stopLive()
    expect(ui.recording).toBe(false)
  })

  it('гласът става клип в пътечката на куклата, действията — маркери; видеото е готово', async () => {
    live.setMode('live')
    await live.startMic('host')
    await live.startMic('guest')
    await countdown()
    expect(ui.live.rec).toBe(true)
    act('exp:smile') // изражение по време на записа
    live.pauseLive()
    expect(ui.live.paused).toBe(true)
    live.pauseLive()
    expect(ui.live.paused).toBe(false)
    await live.stopLive()
    await flush()
    expect(ui.outUrl).toMatch(/^blob:/)
    expect(S.tracks.narr).toHaveLength(1)
    expect(S.tracks.intv).toHaveLength(1)
    expect(S.tracks.narr[0].start).toBe(0)
    expect(perf.getEvents().map(e => e.type)).toEqual(['exp'])
  })

  it('втори запис се добавя след първия', async () => {
    live.setMode('live')
    await live.startMic('host')
    await countdown()
    await live.stopLive()
    await flush()
    const first = S.tracks.narr[0]
    await countdown()
    await live.stopLive()
    await flush()
    expect(S.tracks.narr).toHaveLength(2)
    expect(S.tracks.narr[1].start).toBeGreaterThan(first.start)
  })

  it('„Запази в епизода“ изключено — само видео, епизодът не се пипа', async () => {
    P.liveKeep = false
    live.setMode('live')
    await live.startMic('host')
    await countdown()
    act('exp:angry')
    await live.stopLive()
    await flush()
    expect(ui.outUrl).toMatch(/^blob:/)
    expect(S.tracks.narr).toEqual([])
    expect(perf.getEvents()).toEqual([])
  })

  it('R на живо записва (а не дубъл)', async () => {
    live.setMode('live')
    await live.startMic('host')
    vi.useFakeTimers()
    act('take')
    expect(ui.take).toBe(false)
    expect(ui.countdown).toBe(3)
    act('take') // отмени броенето
    expect(ui.countdown).toBe(0)
    vi.useRealTimers()
  })
})

// Пулт: зареждане, вълнова форма, автоматично калибриране, лента, приглушаване.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Notify } from 'quasar'
import * as mixer from '@/host/mixer.js'
import { ui, S, DEFAULTS } from '@/host/settings.js'

const wav = (name = 'glas.wav') => new File([new Uint8Array(64)], name, { type: 'audio/wav' })
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(() => {
  mixer.clearAll()
  S.lip.narr = { ...DEFAULTS.lip.narr }
  S.mix.narr.offset = 0
  S.mix.music.offset = 0
})

describe('зареждане', () => {
  it('файл → пътечка, вълнова форма и дължина', async () => {
    mixer.loadFile('music', wav('pesen.mp3'))
    expect(ui.ch.music).toMatchObject({ kind: 'file', name: 'pesen.mp3' })
    await flush(); await flush()
    expect(mixer.getWave('music').peaks.length).toBe(1600)
    expect(ui.ch.music.dur).toBe(4)
    expect(ui.dur).toBe(4)
    expect(mixer.getFiles().music.name).toBe('pesen.mp3')
  })

  it('не-звуков файл се отказва с известие', () => {
    const n = vi.spyOn(Notify, 'create').mockImplementation(() => {})
    mixer.loadFile('narr', new File(['x'], 'bележки.txt', { type: 'text/plain' }))
    expect(ui.ch.narr.kind).toBe('none')
    expect(n).toHaveBeenCalledOnce()
    expect(n.mock.calls[0][0].message).toContain('bележки.txt')
  })

  it('гласът се калибрира сам: прагът е над тишината, под гласа', async () => {
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    mixer.loadFile('narr', wav())
    await flush(); await flush()
    const { gate, gain } = S.lip.narr
    expect(gate).toBeGreaterThan(0)
    expect(gate).toBeLessThan(0.2)
    expect(gain).toBeGreaterThanOrEqual(0.4)
    expect(gain).toBeLessThanOrEqual(3)
  })

  it('при отваряне на запазен епизод не се калибрира', async () => {
    S.lip.narr = { gain: 2.5, gate: 0.05 }
    mixer.loadFile('narr', new Blob([new Uint8Array(8)], { type: 'audio/wav' }), 'glas.wav', false)
    await flush(); await flush()
    expect(S.lip.narr).toEqual({ gain: 2.5, gate: 0.05 })
  })

  it('изчистване', () => {
    mixer.loadFile('narr', wav())
    mixer.clearChannel('narr')
    expect(ui.ch.narr.kind).toBe('none')
    expect(mixer.getFiles().narr).toBeUndefined()
  })
})

describe('лента', () => {
  it('дължината = най-късният край с отместванията', async () => {
    mixer.loadFile('music', wav()); mixer.loadFile('narr', wav())
    await flush(); await flush()
    S.mix.narr.offset = 10
    await flush()
    expect(ui.dur).toBe(14)
  })

  it('seek ограничава позицията; play/pause сменят ui.playing', async () => {
    mixer.loadFile('music', wav()); await flush(); await flush()
    mixer.seek(99)
    expect(ui.pos).toBe(4)
    mixer.seek(1)
    mixer.play()
    expect(ui.playing).toBe(true)
    expect(mixer.isPlaying()).toBe(true)
    mixer.pause()
    expect(ui.playing).toBe(false)
    expect(mixer.position()).toBe(1)
  })

  it('без файлове няма какво да се пусне', () => {
    mixer.play()
    expect(ui.playing).toBe(false)
  })
})

describe('анализ', () => {
  it('празна пътечка мълчи; заредена връща сила и бас', () => {
    expect(mixer.analyse('narr')).toEqual({ rms: 0, ratio: 0, bass: 0 })
    mixer.loadFile('narr', wav())
    globalThis.__level = 0.3
    globalThis.__bins = 128
    const a = mixer.analyse('narr')
    expect(a.rms).toBeCloseTo(0.3, 5)
    expect(a.bass).toBeCloseTo(128 / 255, 5)
  })
})

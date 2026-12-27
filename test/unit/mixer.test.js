// Пулт: файлове → клипове, вълнова форма, калибриране, лента, сила на клиповете.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Notify } from 'quasar'
import * as mixer from '@/host/mixer.js'
import * as C from '@/host/clips.js'
import { ui, S, DEFAULTS } from '@/host/settings.js'
import { undo } from '@/host/history.js'

const wav = (name = 'glas.wav') => new File([new Uint8Array(64)], name, { type: 'audio/wav' })
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(() => {
  mixer.clearAll()
  S.lip.narr = { ...DEFAULTS.lip.narr }
  S.mix.narr.offset = 0
  S.mix.music.offset = 0
})

describe('файлове → клипове', () => {
  it('файл → клип, вълнова форма и дължина', async () => {
    const [c] = await mixer.addFiles('music', [wav('pesen.mp3')])
    expect(c).toMatchObject({ start: 0, in: 0, out: 4 })
    expect(ui.ch.music).toMatchObject({ kind: 'file', name: 'pesen.mp3', clips: 1, dur: 4 })
    expect(ui.dur).toBe(4)
    const w = mixer.getWave(c.file)
    expect(w.peaks.length).toBe(4 * w.pps)
    expect(mixer.getFiles()[c.file].name).toBe('pesen.mp3')
    expect(ui.sel).toBe(c.id) // новият клип е избран
  })

  it('няколко файла наведнъж — един след друг; следващото добавяне — след последния', async () => {
    const two = await mixer.addFiles('narr', [wav('a.wav'), wav('b.wav')])
    expect(two.map(c => c.start)).toEqual([0, 4])
    const [third] = await mixer.addFiles('narr', [wav('c.wav')])
    expect(third.start).toBe(8)
    const [atDrop] = await mixer.addFiles('narr', [wav('d.wav')], 20)
    expect(atDrop.start).toBe(20)
    expect(ui.ch.narr).toMatchObject({ clips: 4, name: 'a.wav, b.wav, c.wav, d.wav' })
    expect(ui.dur).toBe(24)
  })

  it('шаблонът „Ревю“: първият клип в празна пътечка пада на отместването', async () => {
    S.mix.narr.offset = 10
    const [c] = await mixer.addFiles('narr', [wav()])
    expect(c.start).toBe(10)
  })

  it('добавянето се отменя с Ctrl+Z', async () => {
    await mixer.addFiles('narr', [wav('a.wav')])
    await mixer.addFiles('narr', [wav('b.wav')])
    undo()
    expect(S.tracks.narr).toHaveLength(1)
    await flush()
    expect(ui.ch.narr.clips).toBe(1)
  })

  it('не-звуков файл се отказва с известие', async () => {
    const n = vi.spyOn(Notify, 'create').mockImplementation(() => {})
    expect(await mixer.addFiles('narr', [new File(['x'], 'bележки.txt', { type: 'text/plain' })])).toEqual([])
    expect(ui.ch.narr.kind).toBe('none')
    expect(n.mock.calls[0][0].message).toContain('bележки.txt')
  })

  it('нечетим файл (повреден или непознат формат) — известие, без клип и без вечно чакане', async () => {
    vi.useFakeTimers()
    const n = vi.spyOn(Notify, 'create').mockImplementation(() => {})
    vi.spyOn(globalThis.AudioContext.prototype, 'decodeAudioData').mockRejectedValueOnce(new Error('EncodingError'))
    const p = mixer.addFiles('narr', [new File([new Uint8Array(20)], 'povreden.mp3', { type: 'audio/mpeg' })])
    await vi.advanceTimersByTimeAsync(4100)
    expect(await p).toEqual([])
    vi.useRealTimers()
    expect(S.tracks.narr).toHaveLength(0)
    expect(n.mock.calls.at(-1)[0]).toMatchObject({ color: 'negative' })
    expect(n.mock.calls.at(-1)[0].message).toContain('povreden.mp3')
  })

  it('loadFile заменя пътечката с един файл (бърз клип)', async () => {
    await mixer.addFiles('narr', [wav('a.wav'), wav('b.wav')])
    await mixer.loadFile('narr', wav('nov.wav'))
    expect(S.tracks.narr).toHaveLength(1)
    expect(ui.ch.narr.name).toBe('nov.wav')
  })

  it('изчистване (може да се отмени)', async () => {
    await mixer.addFiles('narr', [wav()])
    mixer.clearChannel('narr')
    expect(ui.ch.narr.kind).toBe('none')
    undo(); await flush()
    expect(ui.ch.narr.kind).toBe('file')
  })
})

describe('калибриране', () => {
  it('гласът се калибрира сам: прагът е над тишината, под гласа', async () => {
    vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await mixer.addFiles('narr', [wav()])
    await flush(); await flush()
    const { gate, gain } = S.lip.narr
    expect(gate).toBeGreaterThan(0)
    expect(gate).toBeLessThan(0.2)
    expect(gain).toBeGreaterThanOrEqual(0.4)
    expect(gain).toBeLessThanOrEqual(3)
  })

  it('само изрязаните откъси се броят: клип само от тишината не става за калибриране', async () => {
    const n = vi.spyOn(Notify, 'create').mockImplementation(() => {})
    await mixer.addFiles('narr', [wav()], 0, { autoCalibrate: false })
    C.trimEnd(S.tracks.narr[0].id, 1.9) // фалшивият файл: 2 сек тишина, после глас
    await mixer.calibrate('narr')
    expect(n.mock.calls.at(-1)[0].color).not.toBe('positive')
    C.trimEnd(S.tracks.narr[0].id, 4)
    await mixer.calibrate('narr')
    expect(n.mock.calls.at(-1)[0].color).toBe('positive')
  })
})

describe('лента', () => {
  it('дължината = най-късният край от всички пътечки; следва преместванията', async () => {
    await mixer.addFiles('music', [wav()])
    const [c] = await mixer.addFiles('narr', [wav()])
    C.moveClip(c.id, 10)
    await flush()
    expect(ui.dur).toBe(14)
  })

  it('seek ограничава позицията; play/pause сменят ui.playing', async () => {
    await mixer.addFiles('music', [wav()])
    mixer.seek(99)
    expect(ui.pos).toBe(4)
    mixer.seek(1)
    mixer.play()
    expect(ui.playing).toBe(true)
    mixer.pause()
    expect(ui.playing).toBe(false)
    expect(mixer.position()).toBe(1)
  })

  it('без файлове няма какво да се пусне', () => {
    mixer.play()
    expect(ui.playing).toBe(false)
  })

  it('пуска всеки клип от точното място в звука и го спира в края му', async () => {
    const play = HTMLMediaElement.prototype.play
    play.mockClear()
    const [a] = await mixer.addFiles('narr', [wav()])
    const [b] = await mixer.addFiles('narr', [wav()], 6)
    C.trimStart(b.id, 7)          // b: от 7 до 10 на лентата, звук от 1-вата секунда
    mixer.seek(8)
    mixer.play()
    // a е свършил (0–4) — не се пуска; b тръгва веднага от 1 + (8 − 7) = 2 сек в звука
    expect(play).toHaveBeenCalledTimes(1)
    expect(play.mock.contexts[0].currentTime).toBe(2)
    mixer.pause()
    expect(a.id).toBeTruthy()
  })

  it('силата на клипа във времето на звуковата карта: 0 преди, плавно начало, 0 точно в края', async () => {
    const [c] = await mixer.addFiles('narr', [wav()], 2) // 2–6 сек
    C.setFade(c.id, 'fin', 1)
    const gains = vi.spyOn(globalThis.AudioContext.prototype, 'createGain')
    mixer.seek(0)
    mixer.play()
    const ev = gains.mock.results.at(-1).value.gain.events
    expect(ev).toEqual([
      ['set', 0, 0],   // сега: клипът още не е започнал
      ['set', 0, 2],   // начало на клипа (плавно)
      ['ramp', 1, 3],  // до пълна сила за 1 сек
      ['set', 0, 6]    // точно в края — тишина
    ])
    mixer.pause()
  })

  it('застъпени клипове преминават плавно един в друг', async () => {
    const [a] = await mixer.addFiles('narr', [wav()])     // 0–4
    const [b] = await mixer.addFiles('narr', [wav()], 3)  // 3–7, застъпване 1 сек
    const f = C.fades('narr')
    expect(f.get(a.id)).toEqual({ fin: 0, fout: 1 })
    expect(f.get(b.id)).toEqual({ fin: 1, fout: 0 })
    expect(C.gainAt(a, f.get(a.id), 3.5) + C.gainAt(b, f.get(b.id), 0.5)).toBeCloseTo(1)
  })
})

describe('анализ', () => {
  it('празна пътечка мълчи; заредена връща сила и бас', async () => {
    expect(mixer.analyse('narr')).toEqual({ rms: 0, ratio: 0, bass: 0 })
    await mixer.addFiles('narr', [wav()])
    globalThis.__level = 0.3
    globalThis.__bins = 128
    const a = mixer.analyse('narr')
    expect(a.rms).toBeCloseTo(0.3, 5)
    expect(a.bass).toBeCloseTo(128 / 255, 5)
  })
})

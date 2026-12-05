// Монтаж: преместване, рязане на краищата, разделяне, сливане, празнини, плавни преходи, магнит, отмяна.
import { describe, it, expect, beforeEach } from 'vitest'
import * as C from '@/host/clips.js'
import { S, ui, CHANNELS } from '@/host/settings.js'
import { undo, redo, resetHistory } from '@/host/history.js'

const clip = (ch, start, len, file = 'f1', extra = {}) => {
  C.fileDur[file] = C.fileDur[file] || 60
  const c = C.addClip(ch, file, len, start)
  return Object.assign(c, extra)
}
const spans = ch => S.tracks[ch].map(c => [c.start, c.in, c.out])

beforeEach(() => {
  for (const ch of CHANNELS) S.tracks[ch] = []
  for (const k in C.fileDur) delete C.fileDur[k]
  S.mix.narr.offset = 0
  ui.sel = ''
  resetHistory()
})

describe('добавяне и подредба', () => {
  it('без място — след последния клип; винаги подредени по начало', () => {
    clip('narr', 10, 5)
    C.addClip('narr', 'f2', 3)
    clip('narr', 2, 1)
    expect(S.tracks.narr.map(c => c.start)).toEqual([2, 10, 15])
    expect(C.trackEnd('narr')).toBe(18)
  })
  it('clipAt намира клипа под позицията', () => {
    const a = clip('narr', 0, 4), b = clip('narr', 6, 2)
    expect(C.clipAt('narr', 3.9)).toBe(a)
    expect(C.clipAt('narr', 5)).toBeNull()
    expect(C.clipAt('narr', 6)).toBe(b)
    expect(C.clipAt('narr', 8)).toBeNull()
  })
})

describe('преместване', () => {
  it('не под нулата; в друга пътечка', () => {
    const c = clip('narr', 5, 2)
    C.moveClip(c.id, -3)
    expect(c.start).toBe(0)
    C.moveClip(c.id, 4, 'intv')
    expect(S.tracks.narr).toHaveLength(0)
    expect(S.tracks.intv[0]).toMatchObject({ id: c.id, start: 4 })
  })
  it('nudge се отменя', () => {
    const c = clip('narr', 5, 2)
    C.nudge(c.id, 0.1)
    expect(c.start).toBe(5.1)
    undo()
    expect(S.tracks.narr[0].start).toBe(5)
  })
})

describe('рязане на краищата', () => {
  it('лявото: звукът остава на мястото си', () => {
    const c = clip('narr', 10, 8)            // 10–18, звук 0–8
    C.trimStart(c.id, 13)
    expect(spans('narr')).toEqual([[13, 3, 8]])
    C.trimStart(c.id, 5)                     // назад — докъдето има звук (in = 0)
    expect(spans('narr')).toEqual([[10, 0, 8]])
  })
  it('дясното: не след края на файла, не по-късо от минимума', () => {
    const c = clip('narr', 0, 8)
    C.fileDur.f1 = 9
    C.trimEnd(c.id, 20)
    expect(c.out).toBe(9)
    C.trimEnd(c.id, -5)
    expect(C.len(c)).toBe(C.MIN)
  })
  it('плавните преходи не стават по-дълги от клипа', () => {
    const c = clip('narr', 0, 8, 'f1', { fin: 3, fout: 3 })
    C.trimEnd(c.id, 4)
    expect(c.fin + c.fout).toBeLessThanOrEqual(4)
  })
})

describe('разделяне и сливане', () => {
  it('разделя на позицията; двете половини продължават звука', () => {
    const c = clip('narr', 2, 10, 'f1', { fin: 1, fout: 2 })
    const [right] = C.split(5)
    expect(spans('narr')).toEqual([[2, 0, 3], [5, 3, 10]])
    expect(c).toMatchObject({ fin: 1, fout: 0 })
    expect(right).toMatchObject({ fin: 0, fout: 2 })
    expect(C.canJoin(c.id)).toBe(true)
  })
  it('без избор реже всички пътечки под позицията; с пътечка — само нея', () => {
    clip('music', 0, 10); clip('narr', 0, 10); clip('intv', 6, 2)
    expect(C.split(4, { ch: 'narr' })).toHaveLength(1)
    expect(C.split(3)).toHaveLength(2)
    expect(S.tracks.intv).toHaveLength(1)
  })
  it('не реже съвсем до края', () => {
    clip('narr', 0, 4)
    expect(C.split(0.01)).toEqual([])
    expect(C.split(4)).toEqual([])
  })
  it('сливане: обратното на разделяне — само ако звукът и мястото продължават', () => {
    const c = clip('narr', 0, 10)
    const [r] = C.split(4)
    expect(C.joinNext(c.id)).toBe(true)
    expect(spans('narr')).toEqual([[0, 0, 10]])
    const [r2] = C.split(4)
    C.moveClip(r2.id, 5)                      // празнина → не се слива
    expect(C.canJoin(c.id)).toBe(false)
    C.moveClip(r2.id, 4)
    const other = clip('narr', 20, 2, 'f2')
    expect(C.canJoin(r2.id)).toBe(false)      // друг файл
    expect(r && other).toBeTruthy()
  })
  it('разделяне и сливане се отменят и повтарят', () => {
    const c = clip('narr', 0, 10)
    C.split(4)
    C.joinNext(c.id)
    undo(); expect(S.tracks.narr).toHaveLength(2)
    undo(); expect(S.tracks.narr).toHaveLength(1)
    redo(); expect(S.tracks.narr).toHaveLength(2)
  })
})

describe('изтриване и празнини', () => {
  it('изтриване; „изтрий и придърпай“ мести следващите наляво', () => {
    const a = clip('narr', 0, 4), b = clip('narr', 4, 3), c = clip('narr', 9, 2)
    C.removeClip(b.id, true)
    expect(S.tracks.narr.map(x => [x.id, x.start])).toEqual([[a.id, 0], [c.id, 6]])
    C.removeClip(a.id)
    expect(S.tracks.narr.map(x => x.start)).toEqual([6])
  })
  it('затваряне на празнината пред клипа придърпва и всички след него', () => {
    clip('narr', 0, 4); const b = clip('narr', 7, 2); clip('narr', 12, 1)
    expect(C.gapBefore(b.id)).toBe(3)
    C.closeGap(b.id)
    expect(S.tracks.narr.map(x => x.start)).toEqual([0, 4, 9])
    expect(C.closeGap(b.id)).toBe(false)
  })
  it('„един след друг“ маха всички празнини', () => {
    clip('narr', 1, 2); clip('narr', 5, 2); clip('narr', 20, 1)
    C.pack('narr')
    expect(S.tracks.narr.map(x => x.start)).toEqual([1, 3, 5])
  })
})

describe('плавни преходи и магнит', () => {
  it('ръчните преходи', () => {
    const c = clip('narr', 0, 4)
    C.setFade(c.id, 'fin', 10)
    expect(c.fin).toBe(4)
    C.setFade(c.id, 'fout', 1)
    expect(c.fout).toBe(0)                    // няма място
    C.setFade(c.id, 'fin', 1); C.setFade(c.id, 'fout', 1)
    const f = C.fades('narr').get(c.id)
    expect([C.gainAt(c, f, 0.5), C.gainAt(c, f, 2), C.gainAt(c, f, 3.5)]).toEqual([0.5, 1, 0.5])
  })
  it('магнитът хваща края на друг клип, началото и позицията на лентата', () => {
    const a = clip('narr', 0, 4), b = clip('music', 10, 2)
    expect(C.snapTarget([4.1], b.id, 0.2, 0)).toEqual({ t: 4, d: expect.closeTo(-0.1) })
    expect(C.snapTarget([7.05], a.id, 0.2, 7)).toMatchObject({ t: 7 })
    expect(C.snapTarget([6], a.id, 0.2, 0)).toBeNull()
  })
})

// Движението на куклите не зависи от броя кадри в секунда (30, 60, 120) и е плавно.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { _motion, EXPRESSIONS } from '@/host/renderer.js'
import { S, ui, P } from '@/host/settings.js'

const { makePuppet, updatePuppet, approach, spring, decay } = _motion
const lip = { gate: 0.01, gain: 1 }
const opts = (exp = 'calm') => ({ exp, side: 1, flip: false, partnerTalk: 0, active: false, duo: false, pos: { x: 0, y: 0 }, lip, seed: 0 })

/** Пуска куклата `secs` секунди при `fps` кадъра в секунда; voice(t) — звукът в момента. */
function run (fps, secs, voice, exp = () => 'calm') {
  const p = makePuppet(), dt = 1 / fps
  for (let i = 1; i <= Math.round(secs * fps); i++) updatePuppet(p, i * dt, dt, voice(i * dt), opts(exp(i * dt)))
  return p
}

beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5); S.nod = 0.5; ui.hb = false; ui.autoHb = false; P.autopilot = false; ui.gaze = 'auto' })
afterEach(() => vi.restoreAllMocks())

describe('помощници за плавност', () => {
  it('approach и decay: една и съща крива при 30 и при 120 кадъра', () => {
    let a = 0, b = 0, c = 1, d = 1
    for (let i = 0; i < 30; i++) { a = approach(a, 1, 0.1, 1 / 30); c = decay(c, 0.9, 1 / 30) }
    for (let i = 0; i < 120; i++) { b = approach(b, 1, 0.1, 1 / 120); d = decay(d, 0.9, 1 / 120) }
    expect(a).toBeCloseTo(b, 6)
    expect(c).toBeCloseTo(d, 6)
  })
  it('пружината стига целта с лек отскок и не „избухва“ при дълъг кадър', () => {
    const s = { x: 0, v: 0 }
    let peak = 0
    for (let i = 0; i < 120; i++) peak = Math.max(peak, spring(s, 1, 130, 17, 1 / 60))
    expect(peak).toBeGreaterThan(1)        // отскок
    expect(peak).toBeLessThan(1.1)         // но малък
    expect(s.x).toBeCloseTo(1, 2)
    const t = { x: 0, v: 0 }
    spring(t, 1, 1700, 58, 0.1)            // 100 мс кадър (бавна машина)
    expect(Math.abs(t.x)).toBeLessThan(1.5)
  })
})

describe('кукла', () => {
  const talk = t => ({ rms: 0.06 + 0.05 * Math.sin(t * 14), ratio: 0.15, bass: 0 })

  it('устата следва гласа еднакво при 30, 60 и 120 кадъра', () => {
    const steady = () => ({ rms: 0.08, ratio: 0.2, bass: 0 })
    const m = [30, 60, 120].map(fps => run(fps, 1, steady).mouth)
    expect(m[0]).toBeGreaterThan(0.3)
    expect(Math.abs(m[0] - m[2])).toBeLessThan(0.02)
    expect(Math.abs(m[1] - m[2])).toBeLessThan(0.02)
  })

  it('изражението се сменя за същото време при всякакви кадри', () => {
    const exp = t => (t < 0.5 ? 'calm' : 'smile')
    const a = run(30, 0.8, () => ({ rms: 0, ratio: 0, bass: 0 }), exp).exp.smile
    const b = run(120, 0.8, () => ({ rms: 0, ratio: 0, bass: 0 }), exp).exp.smile
    expect(a).toBeGreaterThan(0.8)
    expect(Math.abs(a - b)).toBeLessThan(0.03)
  })

  it('тишина: устата се затваря; говор: главата и тялото мърдат, но малко', () => {
    const q = run(60, 2, () => ({ rms: 0, ratio: 0, bass: 0 }))
    expect(q.mouth).toBeLessThan(0.01)
    const p = run(60, 3, talk)
    expect(Math.abs(p.headY)).toBeLessThan(25)
    expect(Math.abs(p.tilt)).toBeLessThan(0.15)
    expect(Math.abs(p.hair)).toBeLessThan(0.4)
    for (const key in EXPRESSIONS.calm) expect(Number.isFinite(p.exp[key])).toBe(true)
  })

  it('„о“: тъмен звук при отворена уста закръгля устата', () => {
    const dark = run(60, 1, () => ({ rms: 0.12, ratio: 0.05, bass: 0 }))
    const bright = run(60, 1, () => ({ rms: 0.12, ratio: 0.5, bass: 0 }))
    expect(dark.round).toBeGreaterThan(0.5)
    expect(bright.round).toBeLessThan(0.1)
  })

  it('мигането: затваря се за под 0,1 сек и се отваря до 0,25 сек', () => {
    const p = makePuppet()
    p.nextBlink = 0.5
    const seen = []
    for (let i = 1; i <= 60; i++) { updatePuppet(p, i / 60, 1 / 60, { rms: 0, ratio: 0, bass: 0 }, opts()); seen.push([i / 60, p.blink]) }
    const closed = seen.filter(([, b]) => b >= 0.99).map(([t]) => t)
    expect(closed.length).toBeGreaterThan(0)
    expect(closed[0] - 0.5).toBeLessThan(0.1)
    expect(seen.find(([t]) => t > 0.78)[1]).toBe(0)
  })

  it('при хедбенг главата и косата се люшкат силно', () => {
    ui.hb = true
    const p = makePuppet()
    let maxY = 0, maxHair = 0
    for (let i = 1; i <= 120; i++) { updatePuppet(p, i / 60, 1 / 60, { rms: 0, ratio: 0, bass: 0 }, opts()); maxY = Math.max(maxY, p.headY); maxHair = Math.max(maxHair, Math.abs(p.hair)) }
    expect(maxY).toBeGreaterThan(25)
    expect(maxHair).toBeGreaterThan(0.15)
  })
})

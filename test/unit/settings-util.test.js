// Настройки (сливане със запазеното) и помощни функции.
import { describe, it, expect } from 'vitest'
import { merge, DEFAULTS, applySettings, S, isDuo, ui } from '@/host/settings.js'
import { clamp, shade, inkFor, fmtDur, timecode, fitFont, rgba } from '@/host/util.js'

describe('merge — пази типовете', () => {
  it('грешни типове и повреден цвят → стойността по подразбиране', () => {
    const m = merge(DEFAULTS, { bg: 42, grain: 'yes', host: { skin: 'red', style: 'mask' }, mix: { music: { vol: '1' } } })
    expect(m.bg).toBe(DEFAULTS.bg)
    expect(m.grain).toBe(DEFAULTS.grain)
    expect(m.host.skin).toBe(DEFAULTS.host.skin)
    expect(m.host.style).toBe('mask')
    expect(m.mix.music.vol).toBe(DEFAULTS.mix.music.vol)
  })
  it('непознати ключове се изхвърлят, липсващите се допълват', () => {
    const m = merge(DEFAULTS, { evil: 1, lip: { narr: { gain: 2 } } })
    expect(m.evil).toBeUndefined()
    expect(m.lip.narr).toEqual({ gain: 2, gate: DEFAULTS.lip.narr.gate })
    expect(m.lip.intv).toEqual(DEFAULTS.lip.intv)
  })
  it('регресия: визията на водещия и госта пази вида глава, тялото и снимката', () => {
    const photo = { img: 'i1', cx: 10, cy: 20, rx: 5, ry: 6, rot: 0, eyes: [[1, 2], [3, 4]], mouth: [5, 6, 7] }
    const m = merge(DEFAULTS, { host: { head: 'dog', body: 'tee', hair: '#6b4226', paint: 'none' }, guest: { head: 'photo', photo, beard: true } })
    expect(m.host).toMatchObject({ head: 'dog', body: 'tee', hair: '#6b4226' })
    expect(m.guest).toMatchObject({ head: 'photo', beard: true, photo })
    expect(merge(DEFAULTS, {}).host.photo).toBe(null)
    expect(merge(DEFAULTS, { host: { hair: 'кафяво' } }).host.hair).toBe(DEFAULTS.host.hair)
  })
  it('масиви и празни обекти (запазени визии, MIDI)', () => {
    expect(merge({ a: [], b: {} }, { a: [1], b: { 'note:1': 'hb' } })).toEqual({ a: [1], b: { 'note:1': 'hb' } })
    expect(merge({ a: [] }, { a: 'x' })).toEqual({ a: [] })
  })
  it('applySettings заменя всичко и isDuo следва кадъра', () => {
    applySettings({ scene: 'duo', band: 'X' })
    expect(S.band).toBe('X')
    expect(isDuo()).toBe(true)
    applySettings({ scene: 'auto' })
    expect(isDuo()).toBe(false)
    ui.ch.intv.kind = 'file'
    expect(isDuo()).toBe(true)
    ui.ch.intv.kind = 'none'
  })
})

describe('util', () => {
  it('clamp, shade, rgba', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(shade('#808080', 1)).toBe('rgb(255,255,255)')
    expect(shade('#808080', -1)).toBe('rgb(0,0,0)')
    expect(rgba('#ff0000', 0.5)).toBe('rgba(255,0,0,0.5)')
  })
  it('inkFor — тъмен текст на светло, светъл на тъмно', () => {
    expect(inkFor('#ffffff')).toBe('#0d0c0c')
    expect(inkFor('#111111')).toBe('#f6f1ea')
    expect(inkFor('bad')).toBe('#f6f1ea')
  })
  it('време', () => {
    expect(fmtDur(75.9)).toBe('1:15')
    expect(fmtDur(NaN)).toBe('—')
    expect(timecode(3661.5)).toBe('01:01:01:12')
  })
  it('fitFont смалява шрифта, ако текстът не се побира', () => {
    const ctx = { font: '', measureText: () => ({ width: 200 }) }
    expect(fitFont(ctx, 'x', 900, 40, 'U', 400)).toEqual({ size: 40, w: 200 })
    expect(fitFont(ctx, 'x', 900, 40, 'U', 100)).toEqual({ size: 20, w: 100 })
    expect(ctx.font).toBe('900 20px U')
  })
})

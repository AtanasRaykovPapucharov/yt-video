// Двата речника: еднакви ключове, без специални знаци, всеки ключ от кода съществува.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import bg from '@/i18n/bg.js'
import en from '@/i18n/en.js'
import { setLocale, t, locale, LOCALES } from '@/i18n/index.js'
import { P } from '@/host/settings.js'

const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, v]]))
const B = new Map(flat(bg)), E = new Map(flat(en))

function walk (dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const f = path.join(dir, d.name)
    return d.isDirectory() ? walk(f) : /\.(js|vue)$/.test(d.name) ? [f] : []
  })
}

describe('i18n', () => {
  it('има точно два езика: БГ (по подразбиране) и EN', () => {
    expect(LOCALES.map(l => l.value)).toEqual(['bg', 'en'])
    expect(locale()).toBe('bg')
  })

  it('bg и en имат едни и същи ключове', () => {
    expect([...B.keys()].filter(k => !E.has(k))).toEqual([])
    expect([...E.keys()].filter(k => !B.has(k))).toEqual([])
  })

  it('няма празни преводи и специални за vue-i18n знаци', () => {
    for (const [name, map] of [['bg', B], ['en', E]]) {
      for (const [k, v] of map) {
        expect(v, `${name}.${k}`).toBeTruthy()
        expect(/[@$]|\{(?![a-zA-Z]+\})/.test(v), `${name}.${k}: ${v}`).toBe(false)
      }
    }
  })

  it('всеки статичен ключ t(…) в кода съществува', () => {
    const src = path.resolve(process.cwd(), 'src') // Vitest стартира от корена на проекта
    const used = new Set()
    for (const f of walk(src)) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:t|tr)\(\s*'([a-zA-Z0-9_.:-]+)'/g)) if (!m[1].endsWith('.')) used.add(m[1])
    }
    expect(used.size).toBeGreaterThan(100)
    expect([...used].filter(k => !B.has(k))).toEqual([])
  })

  it('setLocale сменя езика, html lang и го запомня', () => {
    setLocale('en')
    expect(t('layout.export')).toBe('Export video')
    expect(document.documentElement.lang).toBe('en')
    expect(P.lang).toBe('en')
    setLocale('xx') // непознат → БГ
    expect(locale()).toBe('bg')
    expect(t('layout.export')).toBe('Изнеси видео')
  })

  it('множествено число', () => {
    expect(t('perf.count', 1)).toBe('1 действие')
    expect(t('perf.count', 5)).toBe('5 действия')
    setLocale('en')
    expect(t('perf.count', 1)).toBe('1 action')
    expect(t('perf.count', 2)).toBe('2 actions')
  })
})

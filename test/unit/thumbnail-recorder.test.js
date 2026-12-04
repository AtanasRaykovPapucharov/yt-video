// Миниатюра (подредба на текста) и изнасяне (3-2-1, отказ, имена на файлове).
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { drawThumbnail } from '@/host/thumbnail.js'

function fakeCanvas () {
  const calls = []
  const ctx = new Proxy({ calls }, {
    get (o, k) {
      if (k in o) return o[k]
      if (k === 'measureText') return s => ({ width: String(s).length * 50 })
      if (k === 'createLinearGradient') return () => ({ addColorStop () {} })
      return (...a) => { calls.push([k, ...a]) }
    },
    set (o, k, v) { o[k] = v; return true }
  })
  return { canvas: { width: 0, height: 0, getContext: () => ctx }, calls }
}

describe('миниатюра', () => {
  it('1280×720, заглавието с главни букви, до 3 реда', () => {
    const { canvas, calls } = fakeCanvas()
    drawThumbnail(canvas, null, { title: 'дълго заглавие за нашия нов епизод с група', sub: 'пънк', acc: '#ff4d2e', side: 'left' })
    expect([canvas.width, canvas.height]).toEqual([1280, 720])
    const texts = calls.filter(c => c[0] === 'fillText').map(c => c[1])
    const title = texts.filter(x => x !== 'пънк')
    expect(title.length).toBeGreaterThan(0)
    expect(title.length).toBeLessThanOrEqual(3)
    expect(title.join(' ')).toBe('ДЪЛГО ЗАГЛАВИЕ ЗА НАШИЯ НОВ ЕПИЗОД С ГРУПА')
    expect(texts).toContain('пънк')
  })
  it('стикер по желание', () => {
    const { canvas, calls } = fakeCanvas()
    drawThumbnail(canvas, null, { title: 'X', acc: '#fff', side: 'bottom', badge: 'ново' })
    expect(calls.some(c => c[0] === 'fillText' && c[1] === 'НОВО')).toBe(true)
  })
})

describe('изнасяне', () => {
  let rec, ui
  beforeEach(async () => {
    vi.useFakeTimers()
    rec = await import('@/host/recorder.js')
    ui = (await import('@/host/settings.js')).ui
    ui.countdown = 0; ui.recording = false; ui.status = ''
  })

  it('името на файла идва от епизода и е безопасно', () => {
    ui.episode.name = 'Интервю: „Група“ / #1'
    expect(rec.downloadName('mp4')).toMatch(/^Интервю-Група-1-\d{8}\.mp4$/)
    ui.episode.name = ''
    expect(rec.downloadName('png')).toMatch(/^epizod-\d{8}\.png$/)
  })

  it('без MediaRecorder — ясно съобщение, без броене', () => {
    delete window.MediaRecorder
    rec.startExport()
    expect(ui.countdown).toBe(0)
    expect(ui.status).toContain('Chrome')
    vi.useRealTimers()
  })

  it('3-2-1 се отменя с второ натискане', () => {
    window.MediaRecorder = class { static isTypeSupported () { return true } }
    HTMLCanvasElement.prototype.captureStream = () => ({ getVideoTracks: () => [] })
    rec.startExport()
    expect(ui.countdown).toBe(3)
    vi.advanceTimersByTime(800)
    expect(ui.countdown).toBe(2)
    rec.startExport() // отказ
    expect(ui.countdown).toBe(0)
    vi.advanceTimersByTime(5000)
    expect(ui.recording).toBe(false)
    vi.useRealTimers()
  })
})

// Общо за e2e: синтетични WAV файлове, начален екран, следене за грешки.
import { expect } from '@playwright/test'
import { Buffer } from 'node:buffer'
import * as zlibMod from 'node:zlib'

/** WAV 16-bit моно: тон с честота hz за sec секунди (0 = тишина). */
export function wav (sec = 3, hz = 220, rate = 8000) {
  const n = Math.round(sec * rate), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(hz ? Math.round(Math.sin(2 * Math.PI * hz * i / rate) * 9000 * (i % rate < rate / 2 ? 1 : 0.2)) : 0, 44 + i * 2)
  return b
}
export const file = (name, sec, hz) => ({ name, mimeType: 'audio/wav', buffer: wav(sec, hz) })

/** Следи за грешки на страницата; извикай check() в края. */
export function watchErrors (page) {
  const errs = []
  page.on('pageerror', e => errs.push('pageerror: ' + e.message))
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()) })
  return { check: () => expect(errs, errs.join('\n')).toEqual([]) }
}

/** Отваря студиото с нов епизод от шаблон. */
export async function startEpisode (page, tpl = 'Разказ', name = 'Тестов епизод') {
  await page.goto('/')
  await expect(page.getByText('Здрасти! Какво правим днес?')).toBeVisible()
  await page.getByRole('radio', { name: tpl }).click()
  await page.getByLabel('Име на епизода').fill(name)
  await page.getByRole('button', { name: 'Започни', exact: true }).click()
  await expect(page.locator('.ep-name')).toHaveText(name)
  // докато прозорецът се затваря, клавишите още отиват при него
  await expect(page.getByText('Здрасти! Какво правим днес?')).toBeHidden()
}

export const resetCloud = () => fetch('http://127.0.0.1:54399/__reset', { method: 'POST' })
export const cloudState = () => fetch('http://127.0.0.1:54399/__state').then(r => r.json())
export const failUploads = n => fetch('http://127.0.0.1:54399/__fail?n=' + n, { method: 'POST' })

/** PNG w×h с цветни ивици (за „снимка на групата“) — без външни файлове. */
export function png (w = 320, h = 200, seed = 1) {
  const { deflateSync, crc32 } = zlibMod
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const i = y * (w * 3 + 1) + 1 + x * 3, band = Math.floor((x + y * seed) / 40) % 3
      raw[i] = band === 0 ? 220 : 40 + seed * 30; raw[i + 1] = band === 1 ? 200 : 60; raw[i + 2] = band === 2 ? 230 : 80 + y % 60
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0)
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
export const photo = (name, w, h, seed) => ({ name, mimeType: 'image/png', buffer: png(w, h, seed) })

// Обща подготовка: jsdom няма Web Audio, медия, canvas и IndexedDB — даваме им лека подмяна.
import 'fake-indexeddb/auto'
import { vi, beforeEach } from 'vitest'
import { config } from '@vue/test-utils'
import { createApp } from 'vue'

/* ---------- Web Audio ---------- */
class FakeNode { connect () { return this } disconnect () {} }
class FakeAnalyser extends FakeNode {
  constructor () { super(); this.fftSize = 1024; this.frequencyBinCount = 512; this.smoothingTimeConstant = 0 }
  getFloatTimeDomainData (a) { a.fill(globalThis.__level || 0) }
  getByteFrequencyData (a) { a.fill(globalThis.__bins || 0) }
}
class FakeParam {
  constructor () { this.value = 1; this.events = [] }
  cancelScheduledValues () { this.events = [] }
  setValueAtTime (v, t) { this.events.push(['set', v, t]) }
  linearRampToValueAtTime (v, t) { this.events.push(['ramp', v, t]) }
}
class FakeGain extends FakeNode { constructor () { super(); this.gain = new FakeParam() } }
export class FakeAudioContext {
  constructor () { this.state = 'running'; this.sampleRate = 48000; this.currentTime = 0; this.destination = new FakeNode() }
  createAnalyser () { return new FakeAnalyser() }
  createGain () { return new FakeGain() }
  createMediaStreamDestination () { const n = new FakeNode(); n.stream = { getAudioTracks: () => [] }; return n }
  createMediaElementSource () { return new FakeNode() }
  createMediaStreamSource () { return new FakeNode() }
  resume () { this.state = 'running'; return Promise.resolve() }
  // „декодира“: 2 сек тишина + 2 сек „глас“ (стойност 0.2)
  decodeAudioData () {
    const sr = 8000, data = new Float32Array(sr * 4)
    for (let i = sr * 2; i < data.length; i++) data[i] = i % 2 ? 0.2 : -0.2
    return Promise.resolve({ duration: 4, sampleRate: sr, getChannelData: () => data })
  }
}
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer'

// тестовете за сървърната част (middleware.js) вървят в чист Node — там няма браузър за подготвяне
const browser = typeof window !== 'undefined'
if (browser) {
const { Quasar, Notify, Dialog } = await import('quasar')
const { i18n, setLocale } = await import('@/i18n/index.js')
globalThis.AudioContext = FakeAudioContext
window.AudioContext = FakeAudioContext

/* ---------- Blob/File: тези на Node се клонират в IndexedDB (тези на jsdom — не) ---------- */
globalThis.Blob = window.Blob = NodeBlob
globalThis.File = window.File = NodeFile

/* ---------- медия ---------- */
Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: vi.fn(function () { this.dispatchEvent(new Event('play')); return Promise.resolve() }) })
Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: vi.fn(function () { this.dispatchEvent(new Event('pause')) }) })
Object.defineProperty(HTMLMediaElement.prototype, 'load', { configurable: true, value: vi.fn() })
URL.createObjectURL = () => 'blob:test/' + Math.random().toString(36).slice(2)
URL.revokeObjectURL = () => {}
if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Response(this).arrayBuffer() }

/* ---------- разни ---------- */
globalThis.ResizeObserver = globalThis.ResizeObserver || class { observe () {} unobserve () {} disconnect () {} }
// Quasar анимира някои преходи с Web Animations
if (!Element.prototype.animate) Element.prototype.animate = function () { return { cancel () {}, finish () {}, onfinish: null, finished: Promise.resolve() } }
HTMLCanvasElement.prototype.getContext = function () { return null } // компонентите без сцена не рисуват

/* ---------- Quasar плъгините (Notify) — и за модули без компонент ---------- */
createApp({}).use(Quasar, { plugins: { Notify, Dialog } })

/* ---------- Vue Test Utils: Quasar + i18n във всеки mount ---------- */
config.global.plugins = [[Quasar, { plugins: { Notify, Dialog }, config: { dark: true } }], i18n]

beforeEach(() => {
  setLocale('bg')
  globalThis.__level = 0
  globalThis.__bins = 0
  try { localStorage.clear() } catch { /* */ }
})
}

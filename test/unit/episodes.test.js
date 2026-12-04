// Епизоди: шаблони, запазване/отваряне (IndexedDB), изтриване, синхронизация с облака.
import { describe, it, expect, beforeEach, vi } from 'vitest'

const cloud = vi.hoisted(() => ({
  remote: [], pushed: [], pulled: [], deleted: [],
  listRemote: vi.fn(async () => cloud.remote),
  remoteUpdated: vi.fn(id => cloud.remote.find(r => r.id === id)?.updated || 0),
  pushEpisode: vi.fn(async (ep, files) => { cloud.pushed.push({ ep, files }) }),
  pullEpisode: vi.fn(async id => {
    cloud.pulled.push(id)
    return {
      ep: { id, name: 'От облака', updated: Date.now() + 10000, dur: 4, settings: { scene: 'duo', band: 'Облак' }, perf: [{ t: 1, type: 'hb', v: true }] },
      blobs: { narr: { blob: new Blob([new Uint8Array(16)], { type: 'audio/wav' }), name: 'glas.wav' } }
    }
  }),
  deleteRemote: vi.fn(async id => { cloud.deleted.push(id) })
}))
vi.mock('@/host/cloud.js', () => cloud)

const ep = await import('@/host/episodes.js')
const { ui, S } = await import('@/host/settings.js')
const { loadFile, getFiles } = await import('@/host/mixer.js')
const perf = await import('@/host/performance.js')
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(async () => {
  ui.cloud.user = null
  Object.assign(cloud, { remote: [], pushed: [], pulled: [], deleted: [] })
  for (const e of await ep.listEpisodes()) await ep.deleteEpisode(e.id, 'local')
})

describe('шаблони', () => {
  it('„Интервю“: двама, имената от полетата, визията остава', async () => {
    S.host.style = 'mask'
    await ep.newEpisode('intv', { name: 'Еп. 1', guestName: 'Гост Х', band: 'Група Y' })
    expect(S.scene).toBe('duo')
    expect(S.guestName).toBe('Гост Х')
    expect(S.band).toBe('Група Y')
    expect(S.host.style).toBe('mask')
    expect(ui.episode.name).toBe('Еп. 1')
  })
  it('„Ревю“ отмества гласа с 10 сек; без име — името на шаблона', async () => {
    await ep.newEpisode('review')
    expect(S.mix.narr.offset).toBe(10)
    expect(ui.episode.name).toBe('Ревю на песен')
  })
})

describe('запазване и отваряне', () => {
  it('настройки, маркери и звук се връщат същите', async () => {
    await ep.newEpisode('narr', { name: 'Пълен' })
    S.band = 'Тестова група'
    perf.setEvents([{ t: 2, type: 'exp', who: 'host', v: 'smile' }])
    loadFile('narr', new File([new Uint8Array(32)], 'glas.wav', { type: 'audio/wav' }))
    await flush(); await flush()
    await ep.saveEpisode()
    const id = ui.episode.id

    await ep.newEpisode('blank', { name: 'Друг' })
    expect(S.band).not.toBe('Тестова група')

    expect(await ep.openEpisode(id)).toBe(true)
    expect(ui.episode.name).toBe('Пълен')
    expect(S.band).toBe('Тестова група')
    expect(perf.exportEvents()).toEqual([{ t: 2, type: 'exp', who: 'host', v: 'smile' }])
    expect(getFiles().narr.name).toBe('glas.wav')
    expect(getFiles().narr.blob.size).toBe(32)
  })

  it('регресия: несъществуващ епизод не се „отваря“ като празен', async () => {
    await ep.newEpisode('narr', { name: 'Текущ' })
    expect(await ep.openEpisode('няма-го')).toBe(false)
    expect(ui.episode.name).toBe('Текущ')
  })

  it('списък, преименуване, изтриване', async () => {
    await ep.newEpisode('narr', { name: 'А' }); await ep.saveEpisode(); const a = ui.episode.id
    await ep.newEpisode('narr', { name: 'Б' }); await ep.saveEpisode()
    let list = await ep.listEpisodes()
    expect(list.map(e => e.name).sort()).toEqual(['А', 'Б'])
    expect(list.every(e => e.where === 'local')).toBe(true)
    await ep.renameEpisode(a, 'А2')
    await ep.deleteEpisode(ui.episode.id)
    list = await ep.listEpisodes()
    expect(list.map(e => e.name)).toEqual(['А2'])
    expect(ui.episode.id).toBe('')
  })
})

describe('облак', () => {
  it('списъкът слива браузъра и облака и казва къде е всеки', async () => {
    await ep.newEpisode('narr', { name: 'Тук' }); await ep.saveEpisode()
    const here = ui.episode.id
    ui.cloud.user = { id: 'u1', email: 'a@b.c' }
    cloud.remote = [
      { id: here, name: 'Тук', updated: 1, dur: 0, files: {}, scene: 'solo' },
      { id: 'там', name: 'Там', updated: 2, dur: 4, files: { narr: { name: 'x.wav' } }, scene: 'duo' }
    ]
    const list = await ep.listEpisodes()
    expect(Object.fromEntries(list.map(e => [e.name, e.where]))).toEqual({ Тук: 'both', Там: 'cloud' })
  })

  it('епизод само в облака се сваля при отваряне', async () => {
    ui.cloud.user = { id: 'u1', email: 'a@b.c' }
    cloud.remote = [{ id: 'там', name: 'От облака', updated: Date.now() + 10000, dur: 4, files: {} }]
    expect(await ep.openEpisode('там')).toBe(true)
    expect(cloud.pulled).toEqual(['там'])
    expect(ui.episode.name).toBe('От облака')
    expect(S.band).toBe('Облак')
    expect(getFiles().narr.name).toBe('glas.wav')
  })

  it('след вход: качва локалните, които ги няма в облака', async () => {
    await ep.newEpisode('narr', { name: 'Само тук' }); await ep.saveEpisode()
    ui.cloud.user = { id: 'u1', email: 'a@b.c' }
    await ep.syncAll()
    await flush()
    expect(cloud.pushed.map(p => p.ep.name)).toContain('Само тук')
  })

  it('изтриване „само от облака“ оставя копието в браузъра', async () => {
    await ep.newEpisode('narr', { name: 'Пази' }); await ep.saveEpisode()
    const id = ui.episode.id
    ui.cloud.user = { id: 'u1', email: 'a@b.c' }
    await ep.deleteEpisode(id, 'cloud')
    expect(cloud.deleted).toEqual([id])
    ui.cloud.user = null
    expect((await ep.listEpisodes()).map(e => e.id)).toContain(id)
  })
})

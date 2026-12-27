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
const { addFiles, getFiles } = await import('@/host/mixer.js')
const C = await import('@/host/clips.js')
const perf = await import('@/host/performance.js')
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(async () => {
  await new Promise(r => setTimeout(r, 80)) // newEpisode() запазва след 50 мс — да не се появи епизод от предишния тест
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
    const [c] = await addFiles('narr', [new File([new Uint8Array(32)], 'glas.wav', { type: 'audio/wav' })])
    C.split(1.5)                       // два клипа от един файл
    C.moveClip(S.tracks.narr[1].id, 6)
    await ep.saveEpisode()
    const id = ui.episode.id

    await ep.newEpisode('blank', { name: 'Друг' })
    expect(S.band).not.toBe('Тестова група')

    expect(await ep.openEpisode(id)).toBe(true)
    expect(ui.episode.name).toBe('Пълен')
    expect(S.band).toBe('Тестова група')
    expect(perf.exportEvents()).toEqual([{ t: 2, type: 'exp', who: 'host', v: 'smile' }])
    expect(S.tracks.narr.map(x => [x.start, x.in, x.out])).toEqual([[0, 0, 1.5], [6, 1.5, 4]])
    expect(S.tracks.narr[0].file).toBe(c.file)
    expect(getFiles()[c.file]).toMatchObject({ name: 'glas.wav' })
    expect(getFiles()[c.file].blob.size).toBe(32)
    expect(ui.dur).toBe(8.5)
  })

  it('снимките на плакатите и голямата снимка се пазят с епизода', async () => {
    globalThis.createImageBitmap = async () => ({ width: 300, height: 200 })
    const photos = await import('@/host/photos.js')
    await ep.newEpisode('narr', { name: 'Със снимки' })
    S.photos[0] = await photos.addImage(new File([new Uint8Array(500)], 'grupa.jpg', { type: 'image/jpeg' }))
    S.pipPhoto = await photos.addImage(new File([new Uint8Array(700)], 'live.jpg', { type: 'image/jpeg' }))
    await ep.saveEpisode()
    const id = ui.episode.id
    await ep.newEpisode('blank', { name: 'Друг' })
    expect(S.photos.every(p => !p)).toBe(true)
    expect(Object.keys(photos.getImages())).toHaveLength(0)
    await ep.openEpisode(id)
    expect(photos.getImages()[S.photos[0]]).toMatchObject({ name: 'grupa.jpg' })
    expect(photos.getImages()[S.pipPhoto].blob.size).toBe(700)
    expect(photos.getImages()[S.pipPhoto].blob.type).toBe('image/jpeg')
  })

  it('нов епизод пази лицето на куклата от снимка (визията остава), а снимките/видеото в кадъра — не', async () => {
    globalThis.createImageBitmap = async () => ({ width: 300, height: 200 })
    const photos = await import('@/host/photos.js')
    const media = await import('@/host/media.js')
    await ep.newEpisode('narr', { name: 'Снимков водещ' })
    const face = await photos.addImage(new File([new Uint8Array(900)], 'lice.jpg', { type: 'image/jpeg' }))
    S.host = { ...S.host, head: 'photo', photo: { img: face, cx: 1, cy: 1, rx: 1, ry: 1, rot: 0, eyes: [[0, 0], [1, 0]], mouth: [0, 1, 1] } }
    await media.addMedia(new File(['v'], 'fon.webm', { type: 'video/webm' }), 'bg')
    await ep.newEpisode('blank', { name: 'Следващ' })
    expect(S.host.photo.img).toBe(face)
    expect(photos.getImages()[face]?.blob.size).toBe(900)
    expect(S.media).toEqual([])
    await ep.saveEpisode()
    const id = ui.episode.id
    await ep.newEpisode('blank', { name: 'Трети' })
    await ep.openEpisode(id)
    expect(photos.getImages()[S.host.photo.img]?.name).toBe('lice.jpg')
    S.host = { ...S.host, head: 'human', photo: undefined }
  })

  it('промени, незапазени при затваряне на таба, се връщат при следващото отваряне', async () => {
    await ep.newEpisode('narr', { name: 'Бърз' }); await ep.saveEpisode()
    const id = ui.episode.id
    const settings = JSON.parse(JSON.stringify(S)); settings.band = 'Спасено'; settings.show.wall = false
    localStorage.setItem('ug-pending', JSON.stringify({ id, at: Date.now() + 5000, name: 'Бърз 2', settings, perf: [{ t: 1, type: 'pip', v: true }] }))
    await ep.newEpisode('blank', { name: 'Друг' })
    localStorage.setItem('ug-pending', JSON.stringify({ id, at: Date.now() + 5000, name: 'Бърз 2', settings, perf: [{ t: 1, type: 'pip', v: true }] }))
    expect(await ep.openEpisode(id)).toBe(true)
    expect(S.band).toBe('Спасено')
    expect(S.show.wall).toBe(false)
    expect(ui.episode).toMatchObject({ name: 'Бърз 2', saved: false })
    expect(perf.exportEvents()).toEqual([{ t: 1, type: 'pip', v: true }])
    // по-старо копие (или от друг епизод) не се ползва
    localStorage.setItem('ug-pending', JSON.stringify({ id, at: 1, name: 'Старо', settings, perf: [] }))
    await ep.saveEpisode()
    S.band = 'Записано'; await ep.saveEpisode()
    localStorage.setItem('ug-pending', JSON.stringify({ id, at: 1, name: 'Старо', settings, perf: [] }))
    await ep.openEpisode(id)
    expect(S.band).toBe('Записано')
  })

  it('стар епизод (един файл на пътечка + отместване) става по един клип', async () => {
    const db = await new Promise(r => { const q = indexedDB.open('ug-puppeteer', 1); q.onsuccess = () => r(q.result) })
    const put = (store, v, k) => new Promise(r => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(v, k); t.oncomplete = r })
    const settings = JSON.parse(JSON.stringify(S)); delete settings.tracks
    settings.mix.narr.offset = 7
    await put('episodes', { id: 'star', name: 'Стар', updated: 1, dur: 11, settings, perf: [], files: { narr: 'stara.wav' } })
    await put('files', new Blob([new Uint8Array(8)], { type: 'audio/wav' }), 'star:narr')
    expect(await ep.openEpisode('star')).toBe(true)
    expect(S.tracks.narr).toHaveLength(1)
    expect(S.tracks.narr[0]).toMatchObject({ file: 'narr', start: 7, in: 0 })
    await flush(); await flush()
    expect(S.tracks.narr[0].out).toBe(4)       // попълва се, щом звукът се прочете
    expect(ui.dur).toBe(11)
    expect(S.mix.narr.offset).toBe(0)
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
    expect(Object.values(getFiles()).map(f => f.name)).toEqual(['glas.wav'])
    expect(S.tracks.narr[0]).toMatchObject({ file: 'narr', start: 0, out: null })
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

// Облак: какво точно праща към Supabase (подменен клиент).
import { describe, it, expect, beforeEach, vi } from 'vitest'

const sb = vi.hoisted(() => {
  const st = { rows: [], uploads: [], removed: [], upserts: [], downloads: [], otp: [], verify: [], authCb: null, single: null }
  const query = () => {
    const q = {
      _f: {},
      select () { return q },
      order () { return Promise.resolve({ data: st.rows, error: null }) },
      eq (k, v) { q._f[k] = v; return q },
      maybeSingle () { return Promise.resolve({ data: st.rows.find(r => r.id === q._f.id) || null, error: null }) },
      single () { return Promise.resolve(st.single || { data: st.rows.find(r => r.id === q._f.id), error: null }) },
      upsert (row, opts) { st.upserts.push({ row, opts }); return Promise.resolve({ error: null }) },
      delete () { return { eq: (k, v) => { st.rows = st.rows.filter(r => r.id !== v); return Promise.resolve({ error: null }) } } }
    }
    return q
  }
  const client = {
    auth: {
      onAuthStateChange: cb => { st.authCb = cb },
      signInWithOtp: async o => { st.otp.push(o); return { error: null } },
      verifyOtp: async o => { st.verify.push(o); return { error: o.token === '123456' ? null : new Error('bad') } },
      signOut: async () => ({ error: null })
    },
    from: () => query(),
    storage: {
      from: () => ({
        upload: async (path, blob, o) => { st.uploads.push({ path, size: blob.size, o }); return { error: null } },
        remove: async paths => { st.removed.push(...paths); return { error: null } },
        download: async path => { st.downloads.push(path); return { data: new Blob([new Uint8Array(4)]), error: null } }
      })
    }
  }
  return { st, client, createClient: vi.fn(() => client) }
})
vi.mock('@supabase/supabase-js', () => ({ createClient: sb.createClient }))

let cloud, ui
const storage = sb.client.storage.from
beforeEach(async () => {
  sb.client.storage.from = storage
  vi.resetModules()
  Object.assign(sb.st, { rows: [], uploads: [], removed: [], upserts: [], downloads: [], otp: [], verify: [], single: null })
  vi.stubEnv('UG_SUPABASE_URL', 'https://x.supabase.co')
  vi.stubEnv('UG_SUPABASE_KEY', 'sb_publishable_x')
  cloud = await import('@/host/cloud.js')
  ui = (await import('@/host/settings.js')).ui
  ui.cloud.user = null
  await cloud.initCloud()
  sb.st.authCb('SIGNED_IN', { user: { id: 'u1', email: 'mc@example.com' } })
})

const blob = n => new Blob([new Uint8Array(n)], { type: 'audio/wav' })
const ep = (over = {}) => ({ id: 'e1', name: 'Еп', updated: 1700000000000, dur: 8, settings: { scene: 'solo' }, perf: [], ...over })

describe('настройка', () => {
  it('без адрес/ключ облакът е изключен', async () => {
    vi.resetModules()
    vi.stubEnv('UG_SUPABASE_URL', '')
    const c = await import('@/host/cloud.js')
    expect(c.cloudConfigured()).toBe(false)
  })
  it('PKCE (не се бие с hash навигацията) и потребителят идва от сесията', () => {
    expect(sb.createClient).toHaveBeenLastCalledWith('https://x.supabase.co', 'sb_publishable_x', expect.objectContaining({ auth: expect.objectContaining({ flowType: 'pkce' }) }))
    expect(ui.cloud).toMatchObject({ enabled: true, user: { id: 'u1', email: 'mc@example.com' } })
  })
})

describe('вход', () => {
  it('линкът връща към същия адрес; кодът се проверява', async () => {
    await cloud.sendLink('mc@example.com')
    expect(sb.st.otp[0]).toMatchObject({ email: 'mc@example.com', options: { emailRedirectTo: location.origin + location.pathname } })
    await expect(cloud.verifyCode('mc@example.com', '000000')).rejects.toThrow()
    await expect(cloud.verifyCode('mc@example.com', '123456')).resolves.toBeUndefined()
  })
})

describe('качване', () => {
  it('звукът — в папката на потребителя; редът — с user_id и onConflict', async () => {
    await cloud.pushEpisode(ep(), { narr: { blob: blob(100), name: 'glas.wav' } })
    expect(sb.st.uploads).toEqual([{ path: 'u1/e1/narr', size: 100, o: { upsert: true, contentType: 'audio/wav' } }])
    const { row, opts } = sb.st.upserts[0]
    expect(opts).toEqual({ onConflict: 'user_id,id' })
    expect(row).toMatchObject({ id: 'e1', user_id: 'u1', name: 'Еп', files: { narr: { name: 'glas.wav', size: 100, path: 'u1/e1/narr' } } })
    expect(row.updated_at).toBe(new Date(1700000000000).toISOString())
    expect(ui.cloud.syncing).toBe(false)
  })

  it('същият файл не се качва повторно; сменен — да; махнат — трие се', async () => {
    const files = { narr: { blob: blob(100), name: 'glas.wav' }, music: { blob: blob(50), name: 'p.mp3' } }
    await cloud.pushEpisode(ep(), files)
    sb.st.uploads.length = 0
    await cloud.pushEpisode(ep(), files)
    expect(sb.st.uploads).toEqual([])
    await cloud.pushEpisode(ep(), { narr: { blob: blob(120), name: 'glas.wav' } })
    expect(sb.st.uploads.map(u => u.path)).toEqual(['u1/e1/narr'])
    expect(sb.st.removed).toEqual(['u1/e1/music'])
  })

  it('грешка в облака се показва, а не се губи', async () => {
    sb.client.storage.from = () => ({ upload: async () => ({ error: new Error('quota') }), remove: async () => ({}) })
    await expect(cloud.pushEpisode(ep(), { narr: { blob: blob(1), name: 'a.wav' } })).rejects.toThrow('quota')
    expect(ui.cloud.error).toBe('quota')
    expect(ui.cloud.syncing).toBe(false)
  })
})

describe('сваляне и списък', () => {
  it('pullEpisode сваля всеки файл и пази типа', async () => {
    sb.st.single = { data: { id: 'e9', name: 'Х', dur: 3, updated_at: '2026-12-01T10:00:00Z', settings: {}, perf: [], files: { narr: { name: 'g.wav', type: 'audio/wav', path: 'u1/e9/narr' } } }, error: null }
    const { ep: e, blobs } = await cloud.pullEpisode('e9')
    expect(sb.st.downloads).toEqual(['u1/e9/narr'])
    expect(e).toMatchObject({ id: 'e9', name: 'Х', updated: Date.parse('2026-12-01T10:00:00Z') })
    expect(blobs.narr.blob.type).toBe('audio/wav')
    expect(blobs.narr.name).toBe('g.wav')
  })
  it('listRemote подготвя дати и запомня кога е обновен всеки', async () => {
    sb.st.rows = [{ id: 'a', name: 'A', dur: 1, files: {}, updated_at: '2026-12-01T00:00:00Z', scene: 'duo' }]
    const list = await cloud.listRemote()
    expect(list[0]).toMatchObject({ id: 'a', scene: 'duo', updated: Date.parse('2026-12-01T00:00:00Z') })
    expect(cloud.remoteUpdated('a')).toBe(Date.parse('2026-12-01T00:00:00Z'))
  })
})

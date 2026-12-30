// Облак (Supabase): вход по имейл и синхронизация на епизодите.
// Включва се само ако при build има адрес и публичен ключ (виж README → Supabase).
// Без тях приложението работи изцяло в браузъра, както досега.
//
//   таблица public.episodes      — настройки, пътечка „Кукловод“, описание на файловете
//   хранилище audio/<user>/<епизод>/<файл> — звуковите файлове (клиповете са в settings.tracks)
//   Достъпът е само до собствените редове и папка (RLS) — supabase/migrations/0001_init.sql
// Библиотеката на Supabase (~180 KB) се зарежда чак когато облакът е настроен — без него не тежи нищо.
import { ui } from './settings.js'

const URL_ = import.meta.env.UG_SUPABASE_URL || ''
const KEY_ = import.meta.env.UG_SUPABASE_KEY || ''
const BUCKET = 'audio'

let sb = null
let ready = null // обещание: клиентът е създаден
const remote = {}  // id на епизод → { updated, files } — последното, което знаем за облака

export const cloudConfigured = () => !!(URL_ && KEY_)
export const client = () => sb

export function initCloud () {
  if (!cloudConfigured()) return Promise.resolve()
  if (ready) return ready
  ui.cloud.enabled = true // бутонът „Облак“ се показва веднага, клиентът идва след малко
  ready = import('@supabase/supabase-js').then(({ createClient }) => {
    sb = createClient(URL_, KEY_, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
    listen()
  })
  return ready
}

function listen () {
  sb.auth.onAuthStateChange((event, session) => {
    const u = session?.user
    ui.cloud.user = u ? { id: u.id, email: u.email || '' } : null
    if (event === 'SIGNED_OUT') for (const k in remote) delete remote[k]
    // линкът от имейла връща ?code=… — чистим адреса, за да не остане в историята
    if (event === 'SIGNED_IN' && /[?&]code=/.test(location.search)) {
      history.replaceState(null, '', location.pathname + location.hash)
    }
  })
}

const userId = () => ui.cloud.user?.id || null
const pathOf = (epId, file) => `${userId()}/${epId}/${file}`

function fail (e) {
  ui.cloud.error = e?.message || String(e)
  throw e
}

/* ---------- вход ---------- */

/** Праща имейл с линк за вход (и 6-цифрен код, ако шаблонът в Supabase го съдържа). */
export async function sendLink (email) {
  await ready
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true }
  })
  if (error) throw error
}

export async function verifyCode (email, token) {
  await ready
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw error
}

export async function signOut () {
  await ready
  await sb.auth.signOut()
  ui.cloud.user = null
}

/* ---------- епизоди ---------- */

/** Списък от облака: [{ id, name, updated, dur, files, scene }] */
export async function listRemote () {
  if (!sb || !userId()) return []
  const { data, error } = await sb.from('episodes')
    .select('id, name, dur, files, updated_at, scene:settings->>scene')
    .order('updated_at', { ascending: false })
  if (error) fail(error)
  ui.cloud.error = ''
  return data.map(r => {
    remote[r.id] = { updated: Date.parse(r.updated_at), files: r.files || {} }
    return { id: r.id, name: r.name, dur: r.dur, files: r.files || {}, updated: Date.parse(r.updated_at), scene: r.scene }
  })
}

export const remoteUpdated = id => remote[id]?.updated || 0

/**
 * Качва епизода: първо звука, който липсва или е сменен, после реда.
 * ep = { id, name, updated, dur, settings, perf }, files = { файл: { blob, name } }
 */
export async function pushEpisode (ep, files) {
  if (!sb || !userId()) return
  ui.cloud.syncing = true
  try {
    if (!remote[ep.id]) {
      const { data } = await sb.from('episodes').select('files, updated_at').eq('id', ep.id).maybeSingle()
      remote[ep.id] = { updated: data ? Date.parse(data.updated_at) : 0, files: data?.files || {} }
    }
    const was = remote[ep.id].files, meta = {}
    for (const k in files) {
      const { blob, name } = files[k]
      const m = { name, size: blob.size, type: blob.type || 'application/octet-stream', path: pathOf(ep.id, k) }
      if (!(was[k] && was[k].name === m.name && was[k].size === m.size)) {
        const { error } = await sb.storage.from(BUCKET).upload(m.path, blob, { upsert: true, contentType: m.type })
        if (error) fail(error)
      }
      meta[k] = m
    }
    const gone = Object.keys(was).filter(k => !meta[k]).map(k => was[k].path).filter(Boolean)
    if (gone.length) await sb.storage.from(BUCKET).remove(gone)

    const row = {
      id: ep.id,
      user_id: userId(),
      name: ep.name,
      dur: ep.dur || 0,
      settings: ep.settings,
      perf: ep.perf,
      files: meta,
      updated_at: new Date(ep.updated).toISOString()
    }
    const { error } = await sb.from('episodes').upsert(row, { onConflict: 'user_id,id' })
    if (error) fail(error)
    remote[ep.id] = { updated: ep.updated, files: meta }
    ui.cloud.error = ''
  } finally {
    ui.cloud.syncing = false
  }
}

/** Сваля епизод: { ep, blobs: { k: { blob, name } } } */
export async function pullEpisode (id) {
  await ready
  const { data, error } = await sb.from('episodes').select('*').eq('id', id).single()
  if (error) fail(error)
  const blobs = {}
  for (const k in data.files || {}) {
    const m = data.files[k]
    const { data: blob, error: e2 } = await sb.storage.from(BUCKET).download(m.path)
    if (e2) fail(e2)
    blobs[k] = { blob: m.type ? new Blob([blob], { type: m.type }) : blob, name: m.name }
  }
  const updated = Date.parse(data.updated_at)
  remote[id] = { updated, files: data.files || {} }
  return {
    ep: { id: data.id, name: data.name, updated, dur: data.dur, settings: data.settings, perf: data.perf },
    blobs
  }
}

export async function deleteRemote (id) {
  if (!sb || !userId()) return
  const files = remote[id]?.files || {}
  const paths = Object.values(files).map(m => m.path).filter(Boolean)
  if (paths.length) await sb.storage.from(BUCKET).remove(paths)
  const { error } = await sb.from('episodes').delete().eq('id', id)
  if (error) fail(error)
  delete remote[id]
}

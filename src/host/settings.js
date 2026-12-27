// Общо състояние.
//   S  — настройки на епизода (визия, сцена, надписи, пулт). Пазят се в епизода и в localStorage.
//   P  — лични предпочитания (автопилот, зони, MIDI, запазени визии). Само в localStorage.
//   ui — състояние на интерфейса (не се пази).
import { reactive, watch } from 'vue'

/** Звуковите пътечки: музика + по един глас за всяка кукла (водещ, гост, кукла 3, кукла 4). */
export const CHANNELS = ['music', 'narr', 'intv', 'v3', 'v4']
export const VOICES = ['narr', 'intv', 'v3', 'v4']

/** Визия на кукла. */
// всички полета на визията трябва да са тук — merge() пази само познатите полета
// (иначе след презареждане котаракът/кучето/куклата от снимка стават пак човек)
const LOOK_BASE = { head: 'human', body: 'hoodie', beard: false, paint: 'none', hair: '#2a1f1a', photo: null }
export const HOST_LOOK = { ...LOOK_BASE, style: 'hood', skin: '#e0a982', cloth: '#1f1e24', acc: '#ff4d2e', glasses: false, pierce: true, phones: true }
export const GUEST_LOOK = { ...LOOK_BASE, style: 'beanie', skin: '#c68863', cloth: '#23402f', acc: '#f0d64a', glasses: true, pierce: false, phones: false }

export const DEFAULTS = {
  host: HOST_LOOK,
  guest: GUEST_LOOK,

  bg: 'basement',       // basement | stage | dark | green
  fmt: 'h',             // h = 16:9, v = 9:16 (Shorts)
  scene: 'auto',        // auto | solo | duo — „auto“ показва всяка кукла, щом гласът ѝ има звук; duo — всички
  // още кукли (до 4 общо): слот 3 и слот 4 — { look, name } или null
  more: [null, null],
  grain: true,
  scan: true,
  recf: false,

  channel: 'ЪНДЪРГРАУНД БГ',
  wall: 'БЕЗ ЛЕЙБЪЛ',
  band: 'Мъртво вълнение',              // примерно име
  info: 'пост-пънк · Пловдив · 2026',   // примерен текст
  guestName: 'Ива Петрова',             // примерно име
  guestRole: 'вокал · Мъртво вълнение', // примерен текст
  lower: true,          // лентата с надписи в началото (после я движи пътечката „Кукловод“)
  // кое се вижда: надписите (отметките до полетата), плакатите, лентата, винетката, всяка кукла
  show: {
    channel: true, wall: true, band: true, info: true, guestName: true, guestRole: true,
    posters: true, lower: true, vignette: true, host: true, guest: true, p3: true, p4: true
  },
  // местене и размер на всеки елемент в кадъра: id → { dx, dy (дял от ширината/височината), s (мащаб) }
  tf: {},
  // цветове на надписите ('' — автоматично, по акцента на водещия)
  colors: { logoBg: '', logoInk: '', logoBar: '', neon: '', lowerBg: '', lowerInk: '', subBg: '', subInk: '' },
  // снимки и видео в кадъра: [{ id, file, kind: image|video, slot: bg|tl|tr|bl|br|c, size, opacity, frame, dim, show }]
  media: [],

  // водещият в ъгъла (картина в картината)
  pip: false,           // в началото на епизода (после го движи пътечката „Кукловод“ — клавиш P)
  pipCorner: 'br',      // tl | tr | bl | br
  pipSize: 0.42,        // 0.25…0.6 — височина на рамката спрямо кадъра
  pipPhoto: '',         // id на снимка на цял екран, докато водещият е в ъгъла

  // истински снимки на плакатите отзад (фон „Мазе“): id на снимка за всеки плакат, '' — нарисуван
  photos: ['', '', '', '', ''],
  photoStyle: 'color',  // color | xerox (черно-бяло, като ксерокопие)

  // устни: за всеки глас поотделно (нагласят се с „Калибрирай“)
  lip: {
    narr: { gain: 1.2, gate: 0.012 },
    intv: { gain: 1.2, gate: 0.012 },
    v3: { gain: 1.2, gate: 0.012 },
    v4: { gain: 1.2, gate: 0.012 }
  },

  // клипове на всяка пътечка: { id, file, start, in, out, fin, fout } (сек) — виж clips.js
  tracks: { music: [], narr: [], intv: [], v3: [], v4: [] },

  // пулт: сила, заглушен; offset — къде пада първият клип в празна пътечка (шаблонът „Ревю“)
  mix: {
    music: { vol: 0.7, offset: 0, mute: false },
    narr: { vol: 1, offset: 0, mute: false },
    intv: { vol: 1, offset: 0, mute: false },
    v3: { vol: 1, offset: 0, mute: false },
    v4: { vol: 1, offset: 0, mute: false }
  },
  duck: true,           // приглушава музиката, докато някой говори
  nod: 0.5              // кимане с ритъма: 0 = нищо, 1 = хедбенг
}

export const PREF_DEFAULTS = {
  lang: 'bg',           // език на интерфейса: bg | en
  split: 68,            // % от височината за сцената (останалото — пътечките)
  mtab: 'tracks',       // телефон/таблет: отворен раздел (tracks | puppet)
  autopilot: true,      // автоматичен поглед, хедбенг при соло на музиката, леки усмивки
  safe: true,           // зони за бутоните на YouTube в прегледа (Shorts)
  marker: true,         // показва коя кукла управляваш (само в прегледа)
  midiMap: {},          // 'note:60' → 'exp:smile'
  presets: [],          // [{ name, look }]
  mode: 'build',        // build — монтаж; live — на живо (запомня се)
  // на живо: микрофон за всяка кукла — id на устройство, '' (по подразбиране) или 'off'
  mics: { host: '', guest: 'off', p3: 'off', p4: 'off' },
  liveKeep: true,       // на живо: гласът и действията остават в епизода (за монтаж после)
  liveMusic: true,      // на живо: музиката от пътечката свири по време на записа
  liveMonitor: false,   // на живо: чуваш се в слушалките
  welcomed: false
}

const HEX = /^#[0-9a-f]{6}$/i

/** Слива запазени данни върху стойности по подразбиране, като пази типовете. */
export function merge (def, saved) {
  if (Array.isArray(def)) return Array.isArray(saved) ? saved : [...def]
  const out = {}
  for (const k in def) {
    const d = def[k], s = saved?.[k]
    if (d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length) out[k] = merge(d, s && typeof s === 'object' ? s : {})
    else if (d && typeof d === 'object') out[k] = s && typeof s === 'object' ? s : (Array.isArray(d) ? [...d] : { ...d })
    else if (s === undefined || typeof s !== typeof d) out[k] = d
    else if (typeof d === 'string' && d.startsWith('#') && !HEX.test(s)) out[k] = d
    else out[k] = s
  }
  return out
}

const read = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} } }
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private mode */ } }

/** Настройки на епизода — рендърът ги чете на всеки кадър. */
// клиповете идват само от отворения епизод (звукът е в IndexedDB, не в localStorage)
export const S = reactive(merge(DEFAULTS, { ...read('ug-puppeteer-2'), tracks: undefined }))
export const sVer = { v: 0 } // расте при всяка промяна на S (за кеша на изгледа във времето)
watch(S, () => { sVer.v++ }, { deep: true, flush: 'sync' })
watch(S, () => write('ug-puppeteer-2', S), { deep: true })

/** Заменя всички настройки (при отваряне на епизод или шаблон). */
export function applySettings (data) {
  const m = merge(DEFAULTS, data)
  for (const k in m) S[k] = m[k]
}

export const P = reactive(merge(PREF_DEFAULTS, read('ug-prefs')))
watch(P, () => write('ug-prefs', P), { deep: true })

export const emptyCh = () => ({ kind: 'none', name: '', dur: 0, clips: 0 }) // kind: none | file | mic

/** Състояние на интерфейса (не се пази). */
export const ui = reactive({
  settings: false,      // чекмедже с настройки (дясно, отваря се с бутон)
  dragging: false,      // влачи се файл над прозореца
  timeline: true,       // лентата отдолу е разгъната
  panel: true,          // панел на кукловода (ляво, по подразбиране отворен)
  ch: { music: emptyCh(), narr: emptyCh(), intv: emptyCh(), v3: emptyCh(), v4: emptyCh() },
  waveVer: 0,           // расте, когато се появи нова вълнова форма
  imgVer: 0,            // расте, когато се зареди снимка
  status: '',           // кратък ред под лентата
  playing: false,
  pos: 0,               // позиция на общата лента (сек)
  dur: 0,               // обща дължина (сек)

  countdown: 0,         // 3-2-1 преди запис
  recording: false,
  recTime: '0:00',
  outUrl: '',
  outInfo: '',
  outExt: 'mp4',

  take: false,          // „Дубъл“ е включен — действията се записват в пътечката
  perfVer: 0,           // расте при промяна на пътечката „Кукловод“
  canUndo: false,
  canRedo: false,
  calibrating: '',      // id на гласа, който се калибрира

  // монтаж
  sel: '',              // id на избрания клип
  dragClip: '',         // id на клипа, който се влачи в момента
  dragInfo: '',         // надпис докато се влачи (време, дължина)
  nudgeBig: false,      // Shift + , . — с цяла секунда
  snap: null,           // време, към което се е „залепил“ влаченият клип (за водещата линия)
  tl: { from: 0, len: 30, fit: true }, // видимата част от лентата (сек); fit — побира целия епизод

  // режим: build — монтаж (лента, клипове, дубли); live — запис на живо с микрофон (P.mode го помни)
  mode: P.mode === 'live' ? 'live' : 'build',
  // на живо: кой микрофон е включен, нива, запис
  live: { on: { host: false, guest: false, p3: false, p4: false }, rec: false, paused: false, keep: true, devices: [] },

  // редактор на кадъра: E — избираш елемент върху сцената, местиш го и му сменяш размера
  edit: false,
  elSel: '',            // id на избрания елемент (logo, neon, lower, host, guest, p3, p4, media:…)

  // кукловод
  puppet: 'host',       // коя кукла управляваш: host | guest | p3 | p4
  exp: { host: 'calm', guest: 'calm', p3: 'calm', p4: 'calm' },
  gaze: 'auto',         // auto | camera | partner
  hb: false,            // хедбенг (и двете кукли)
  lower: true,          // лентата с надписи в момента
  pip: false,           // водещият е в ъгъла в момента
  autoHb: false,        // автопилотът е пуснал хедбенг

  // епизод
  episode: { id: '', name: '', saved: true },

  // галерия с водещи: target — id на куклата, чиято визия сменяш, или 'new' за нова кукла
  gallery: { open: false, target: '' },
  photoPuppet: { open: false, target: '' }, // водещ от снимка (target — както при галерията)

  // прозорци
  dlg: { welcome: false, episodes: false, thumb: false, help: false, midi: false, account: false },

  // облак (Supabase) — само ако е настроен
  cloud: { enabled: false, user: null, syncing: false, error: '' },

  // входни устройства
  midi: { state: 'off', inputs: [], learn: '' },   // off | on | denied | none
  pad: { connected: false, name: '' }
})

/** Нереактивни данни по време на работа. */
export const rt = { recStart: 0, clean: false, liveRec: null, livePause: null } // clean — кадър без лента (за миниатюра); liveRec/livePause — запис на живо (live.js)

export const isDemo = () => Object.values(ui.ch).every(c => c.kind === 'none')

/* ---------- състав: водещ, гост и още до две кукли ---------- */

export const PUPPET_IDS = ['host', 'guest', 'p3', 'p4']
export const voiceOf = id => VOICES[PUPPET_IDS.indexOf(id)] || 'narr'

/** Всички кукли в епизода: [{ id, voice, look, name }]. src — настройките (или изгледът в момент от времето). */
export function cast (src = S) {
  const list = [
    { id: 'host', voice: 'narr', look: src.host, name: '' },
    { id: 'guest', voice: 'intv', look: src.guest, name: src.guestName }
  ]
  src.more.forEach((m, i) => { if (m?.look) list.push({ id: PUPPET_IDS[i + 2], voice: VOICES[i + 2], look: m.look, name: m.name || '' }) })
  return list
}

/**
 * Кои кукли са в кадъра: соло — само водещият; „всички“ — всички; авто — водещият + всеки, чийто глас има звук.
 * Скритите в „Елементи“ не се показват.
 */
export function visibleCast (src = S) {
  const all = cast(src).filter(c => src.show?.[c.id] !== false)
  if (src.scene === 'solo') return all.filter(c => c.id === 'host')
  if (src.scene === 'duo') return all
  if (ui.mode === 'live') return all.filter(c => c.id === 'host' || ui.live.on[c.id])
  return all.filter(c => c.id === 'host' || ui.ch[c.voice]?.kind !== 'none')
}
export const isDuo = () => visibleCast().length > 1

/** Нова кукла в първия свободен слот (3 или 4). Връща id или ''. Показва всички, за да се види веднага. */
export function addPuppet (look) {
  const i = S.more.findIndex(m => !m)
  if (i < 0) return ''
  S.more[i] = { look: JSON.parse(JSON.stringify(look)), name: '' }
  if (S.scene === 'auto') S.scene = 'duo'
  return PUPPET_IDS[i + 2]
}

/** Маха кукла 3 или 4 (звукът в пътечката ѝ се маха от извикващия). */
export function removePuppet (id) {
  const i = PUPPET_IDS.indexOf(id) - 2
  if (i < 0) return
  S.more[i] = null
  if (ui.puppet === id) ui.puppet = 'host'
}
export const lookOf = (id, src = S) => cast(src).find(c => c.id === id)?.look

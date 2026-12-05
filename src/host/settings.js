// Общо състояние.
//   S  — настройки на епизода (визия, сцена, надписи, пулт). Пазят се в епизода и в localStorage.
//   P  — лични предпочитания (автопилот, зони, MIDI, запазени визии). Само в localStorage.
//   ui — състояние на интерфейса (не се пази).
import { reactive, watch } from 'vue'

/** Звуковите пътечки. */
export const CHANNELS = ['music', 'narr', 'intv']

/** Визия на кукла. */
export const HOST_LOOK = { style: 'hood', skin: '#e0a982', cloth: '#1f1e24', acc: '#ff4d2e', glasses: false, pierce: true, phones: true }
export const GUEST_LOOK = { style: 'beanie', skin: '#c68863', cloth: '#23402f', acc: '#f0d64a', glasses: true, pierce: false, phones: false }

export const DEFAULTS = {
  host: HOST_LOOK,
  guest: GUEST_LOOK,

  bg: 'basement',       // basement | stage | dark | green
  fmt: 'h',             // h = 16:9, v = 9:16 (Shorts)
  scene: 'auto',        // auto | solo | duo — „auto“ показва госта, щом пътечката „Интервю“ има звук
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
  // кои надписи се виждат (отметките до полетата)
  show: { channel: true, wall: true, band: true, info: true, guestName: true, guestRole: true },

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
    intv: { gain: 1.2, gate: 0.012 }
  },

  // клипове на всяка пътечка: { id, file, start, in, out, fin, fout } (сек) — виж clips.js
  tracks: { music: [], narr: [], intv: [] },

  // пулт: сила, заглушен; offset — къде пада първият клип в празна пътечка (шаблонът „Ревю“)
  mix: {
    music: { vol: 0.7, offset: 0, mute: false },
    narr: { vol: 1, offset: 0, mute: false },
    intv: { vol: 1, offset: 0, mute: false }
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
  ch: { music: emptyCh(), narr: emptyCh(), intv: emptyCh() },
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

  // кукловод
  puppet: 'host',       // коя кукла управляваш: host | guest
  exp: { host: 'calm', guest: 'calm' },
  gaze: 'auto',         // auto | camera | partner
  hb: false,            // хедбенг (и двете кукли)
  lower: true,          // лентата с надписи в момента
  pip: false,           // водещият е в ъгъла в момента
  autoHb: false,        // автопилотът е пуснал хедбенг

  // епизод
  episode: { id: '', name: '', saved: true },

  // прозорци
  dlg: { welcome: false, episodes: false, thumb: false, help: false, midi: false, account: false },

  // облак (Supabase) — само ако е настроен
  cloud: { enabled: false, user: null, syncing: false, error: '' },

  // входни устройства
  midi: { state: 'off', inputs: [], learn: '' },   // off | on | denied | none
  pad: { connected: false, name: '' }
})

/** Нереактивни данни по време на работа. */
export const rt = { recStart: 0, clean: false } // clean — кадър без лента (за миниатюра)

export const isDemo = () => Object.values(ui.ch).every(c => c.kind === 'none')
export const isDuo = () => S.scene === 'duo' || (S.scene === 'auto' && ui.ch.intv.kind !== 'none')

// Всички действия на кукловода на едно място — клавиши, бутони, MIDI и геймпад викат act().
import { S, ui, isDuo } from './settings.js'
import { togglePlay, seek, position } from './mixer.js'
import { perform, toggleTake } from './performance.js'

export const EXP_ORDER = ['calm', 'smile', 'surp', 'angry']
export const EXP_LABELS = { calm: 'Спокоен', smile: 'Усмивка', surp: 'Изненада', angry: 'Яд' }
export const GAZE_ORDER = ['auto', 'camera', 'partner']
export const GAZE_LABELS = { auto: 'Авто', camera: 'Камера', partner: 'Към другия' }

/** Списък за MIDI „научи“ и подсказката с клавиши. */
export const ACTIONS = [
  { id: 'exp:calm', label: 'Спокоен', key: '1' },
  { id: 'exp:smile', label: 'Усмивка', key: '2' },
  { id: 'exp:surp', label: 'Изненада', key: '3' },
  { id: 'exp:angry', label: 'Яд', key: '4' },
  { id: 'puppet', label: 'Смени куклата', key: 'Q' },
  { id: 'gaze:cycle', label: 'Поглед: следващ', key: 'G' },
  { id: 'hb', label: 'Хедбенг', key: 'H' },
  { id: 'lower', label: 'Лента с надписи', key: 'L' },
  { id: 'take', label: 'Дубъл вкл./изкл.', key: 'R' },
  { id: 'play', label: 'Пусни / пауза', key: 'интервал' },
  { id: 'home', label: 'Към началото', key: 'Home' }
]

export function setPuppet (p) {
  if (p === 'guest' && !isDuo()) return
  ui.puppet = p
}

export function act (name) {
  if (!name) return
  if (name.startsWith('exp:')) {
    // гостът не се вижда → изражението отива на водещия
    const who = ui.puppet === 'guest' && isDuo() ? 'guest' : 'host'
    perform('exp', name.slice(4), who)
  } else if (name.startsWith('gaze:')) {
    const v = name.slice(5)
    perform('gaze', v === 'cycle' ? GAZE_ORDER[(GAZE_ORDER.indexOf(ui.gaze) + 1) % GAZE_ORDER.length] : v)
  } else if (name === 'puppet') {
    setPuppet(ui.puppet === 'host' ? 'guest' : 'host')
  } else if (name === 'hb') {
    perform('hb', !ui.hb)
  } else if (name === 'lower') {
    perform('lower', !ui.lower)
  } else if (name === 'take') {
    toggleTake()
  } else if (name === 'play') {
    if (!ui.recording && !ui.countdown) togglePlay()
  } else if (name === 'home') {
    if (!ui.recording && !ui.countdown) seek(0)
  } else if (name === 'back') {
    if (!ui.recording) seek(position() - 2)
  } else if (name === 'fwd') {
    if (!ui.recording) seek(position() + 2)
  }
}

// лентата в началото на епизода следва настройката
export function resetLive () {
  ui.exp.host = 'calm'
  ui.exp.guest = 'calm'
  ui.gaze = 'auto'
  ui.hb = false
  ui.lower = S.lower
}

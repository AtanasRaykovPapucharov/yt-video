// Всички действия на кукловода на едно място — клавиши, бутони, MIDI и геймпад викат act().
import { S, ui, rt, visibleCast, CHANNELS, PUPPET_IDS } from './settings.js'
import { togglePlay, seek, position } from './mixer.js'
import { perform, toggleTake, undo, redo } from './performance.js'
import * as C from './clips.js'
import { zoomIn, zoomOut, fit } from './viewport.js'
import { hideElement, removeMediaUndo } from './elements.js'

export const EXP_ORDER = ['calm', 'smile', 'surp', 'angry']
export const GAZE_ORDER = ['auto', 'camera', 'partner']

/**
 * Списък за MIDI „научи“ и подсказката с клавиши.
 * Етикетът е ключ за превод: t('act.' + id) — напр. act['exp:calm'].
 * key: 'space' се превежда (интервал / Space).
 */
export const ACTIONS = [
  { id: 'exp:calm', key: '1' },
  { id: 'exp:smile', key: '2' },
  { id: 'exp:surp', key: '3' },
  { id: 'exp:angry', key: '4' },
  { id: 'puppet', key: 'Q' },
  { id: 'gaze:cycle', key: 'G' },
  { id: 'hb', key: 'H' },
  { id: 'lower', key: 'L' },
  { id: 'pip', key: 'P' },
  { id: 'take', key: 'R' },
  { id: 'edit', key: 'E' },
  { id: 'play', key: 'space' },
  { id: 'home', key: 'Home' },
  { id: 'undo', key: 'Ctrl+Z' },
  { id: 'redo', key: 'Ctrl+Shift+Z' },
  { id: 'split', key: 'S' },
  { id: 'del', key: 'Delete' },
  { id: 'rdel', key: 'Shift+Delete' },
  { id: 'nudgeL', key: ',' },
  { id: 'nudgeR', key: '.' },
  { id: 'zoomIn', key: '+' },
  { id: 'zoomOut', key: '−' },
  { id: 'zoomFit', key: '0' }
]

/** Разделя на позицията: избрания клип, ако е под нея; иначе всичко под нея. */
export function splitHere () {
  const p = position(), f = ui.sel && C.find(ui.sel)
  const only = f && f.clip.start < p && p < C.end(f.clip) ? { id: ui.sel } : {}
  const made = C.split(p, only)
  if (made.length === 1) ui.sel = made[0].id
  return made.length
}

/** Има ли какво да се раздели на позицията (за бутона ✂). */
export const canSplit = p => CHANNELS.some(ch => S.tracks[ch].some(c => p > c.start + C.MIN && p < C.end(c) - C.MIN))

/** Избира куклата, която управляваш (само ако е в кадъра). */
export function setPuppet (p) {
  if (!visibleCast().some(c => c.id === p)) return
  ui.puppet = p
}

/** Активната кукла — ако избраната не е в кадъра, водещият. */
export const activePuppet = () => (visibleCast().some(c => c.id === ui.puppet) ? ui.puppet : 'host')

export function act (name) {
  if (!name) return
  if (name.startsWith('exp:')) {
    // избраната кукла не се вижда → изражението отива на водещия
    perform('exp', name.slice(4), activePuppet())
  } else if (name.startsWith('gaze:')) {
    const v = name.slice(5)
    perform('gaze', v === 'cycle' ? GAZE_ORDER[(GAZE_ORDER.indexOf(ui.gaze) + 1) % GAZE_ORDER.length] : v)
  } else if (name === 'puppet') {
    // Q — следващата кукла в кадъра
    const ids = visibleCast().map(c => c.id)
    ui.puppet = ids[(ids.indexOf(activePuppet()) + 1) % ids.length]
  } else if (name === 'hb') {
    perform('hb', !ui.hb)
  } else if (name === 'lower') {
    perform('lower', !ui.lower)
  } else if (name === 'pip') {
    perform('pip', !ui.pip)
  } else if (name === 'take') {
    if (ui.mode === 'live') rt.liveRec?.()
    else toggleTake()
  } else if (name === 'edit') {
    ui.edit = !ui.edit
    if (!ui.edit) ui.elSel = ''
  } else if (ui.mode === 'live' && ['play', 'home', 'back', 'fwd'].includes(name)) {
    // на живо няма лента: интервалът е пауза/продължи на записа
    if (name === 'play' && ui.live.rec) rt.livePause?.()
  } else if (name === 'play') {
    if (!ui.recording && !ui.countdown) togglePlay()
  } else if (name === 'home') {
    if (!ui.recording && !ui.countdown) seek(0)
  } else if (name === 'undo') {
    if (!ui.recording) undo()
  } else if (name === 'redo') {
    if (!ui.recording) redo()
  } else if (ui.edit && ui.elSel && (name === 'del' || name === 'rdel')) {
    // в редактора на кадъра Delete скрива избрания елемент (снимка/видео — маха)
    if (ui.elSel.startsWith('media:')) removeMediaUndo(ui.elSel.slice(6))
    else hideElement(ui.elSel)
    ui.elSel = ''
  } else if (name === 'split' || name === 'del' || name === 'rdel' || name === 'nudgeL' || name === 'nudgeR') {
    if (ui.recording || ui.countdown || ui.take) return
    if (name === 'split') splitHere()
    else if (!ui.sel) return
    else if (name === 'del' || name === 'rdel') C.removeClip(ui.sel, name === 'rdel')
    else C.nudge(ui.sel, (name === 'nudgeL' ? -1 : 1) * (ui.nudgeBig ? 1 : 0.1))
  } else if (name === 'zoomIn') {
    zoomIn()
  } else if (name === 'zoomOut') {
    zoomOut()
  } else if (name === 'zoomFit') {
    fit()
  } else if (name === 'back') {
    if (!ui.recording) seek(position() - 2)
  } else if (name === 'fwd') {
    if (!ui.recording) seek(position() + 2)
  }
}

// лентата в началото на епизода следва настройката
export function resetLive () {
  for (const id of PUPPET_IDS) ui.exp[id] = 'calm'
  ui.gaze = 'auto'
  ui.hb = false
  ui.lower = S.lower
  ui.pip = S.pip
}

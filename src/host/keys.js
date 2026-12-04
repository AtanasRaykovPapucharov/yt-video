// Клавиши (e.code — работят и на българска подредба). Пълният списък е в ACTIONS (actions.js).
import { ui } from './settings.js'
import { act } from './actions.js'

const MAP = {
  Digit1: 'exp:calm', Digit2: 'exp:smile', Digit3: 'exp:surp', Digit4: 'exp:angry',
  Numpad1: 'exp:calm', Numpad2: 'exp:smile', Numpad3: 'exp:surp', Numpad4: 'exp:angry',
  KeyQ: 'puppet', KeyG: 'gaze:cycle', KeyH: 'hb', KeyL: 'lower', KeyR: 'take',
  Home: 'home', ArrowLeft: 'back', ArrowRight: 'fwd'
}

function onKey (e) {
  const t = e.target
  if (t.closest?.('input,textarea,select,[contenteditable],.q-dialog')) return
  // Ctrl/Cmd+Z — отмени, Ctrl/Cmd+Shift+Z или Ctrl+Y — повтори (пътечката „Кукловод“)
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {
    e.preventDefault()
    act(e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo')
    return
  }
  if (e.code === 'Escape' && ui.settings) { ui.settings = false; return }
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
  if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { ui.dlg.help = true; return }
  if (e.code === 'Space') {
    if (t.closest?.('button,[role=button],[role=slider]')) return
    e.preventDefault()
    act('play')
    return
  }
  if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && t.closest?.('[role=slider]')) return
  const a = MAP[e.code]
  if (a) { e.preventDefault(); act(a) }
}

export function installKeys () {
  document.addEventListener('keydown', onKey)
  return () => document.removeEventListener('keydown', onKey)
}

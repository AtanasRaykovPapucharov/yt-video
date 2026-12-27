// Клавиши (e.code — работят и на българска подредба). Пълният списък е в ACTIONS (actions.js).
import { ui } from './settings.js'
import { act } from './actions.js'
import { nudgeElement } from './elements.js'

const MAP = {
  Digit1: 'exp:calm', Digit2: 'exp:smile', Digit3: 'exp:surp', Digit4: 'exp:angry',
  Numpad1: 'exp:calm', Numpad2: 'exp:smile', Numpad3: 'exp:surp', Numpad4: 'exp:angry',
  KeyQ: 'puppet', KeyG: 'gaze:cycle', KeyH: 'hb', KeyL: 'lower', KeyP: 'pip', KeyR: 'take', KeyE: 'edit',
  Home: 'home', ArrowLeft: 'back', ArrowRight: 'fwd',
  // монтаж
  KeyS: 'split', Delete: 'del', Backspace: 'del', Comma: 'nudgeL', Period: 'nudgeR',
  Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut', Digit0: 'zoomFit', Numpad0: 'zoomFit'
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
  if (e.code === 'Escape' && ui.edit) { if (ui.elSel) ui.elSel = ''; else ui.edit = false; return }
  if (e.code === 'Escape' && ui.settings) { ui.settings = false; return }
  // редактор на кадъра: стрелките местят избрания елемент (Shift — по-бързо)
  if (ui.edit && ui.elSel && e.code.startsWith('Arrow') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault()
    const d = e.shiftKey ? 0.05 : 0.01
    nudgeElement(ui.elSel, e.code === 'ArrowLeft' ? -d : e.code === 'ArrowRight' ? d : 0, e.code === 'ArrowUp' ? -d : e.code === 'ArrowDown' ? d : 0)
    return
  }
  if (e.code === 'Escape' && ui.sel) { ui.sel = ''; return }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  // Shift + Delete — изтрий и придърпай; Shift + , . — с цяла секунда (тези може да се задържат)
  if (e.shiftKey && (e.code === 'Delete' || e.code === 'Backspace')) { e.preventDefault(); act('rdel'); return }
  if (e.code === 'Comma' || e.code === 'Period') {
    e.preventDefault()
    ui.nudgeBig = e.shiftKey
    act(MAP[e.code])
    ui.nudgeBig = false // MIDI и геймпадът винаги местят с 0,1 сек
    return
  }
  if (e.repeat) return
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

// Геймпад (Xbox/PlayStation подредба през Gamepad API).
//   A спокоен · X усмивка · Y изненада · B яд · LB смени куклата · RB хедбенг
//   Back лента · Start пусни/пауза · кръстачка ↑ поглед · лява палка → накъде гледа активната кукла
import { ui } from './settings.js'
import { act } from './actions.js'

const BUTTONS = { 0: 'exp:calm', 2: 'exp:smile', 3: 'exp:surp', 1: 'exp:angry', 4: 'puppet', 5: 'hb', 8: 'lower', 9: 'play', 12: 'gaze:cycle' }
/** [бутон, ключ за превод на действието] — бутон 'stick' също се превежда. */
export const GAMEPAD_HELP = [
  ['A', 'act.exp:calm'], ['X', 'act.exp:smile'], ['Y', 'act.exp:surp'], ['B', 'act.exp:angry'],
  ['LB', 'act.puppet'], ['RB', 'act.hb'], ['Back', 'act.lower'], ['Start', 'act.play'],
  ['↑', 'act.gaze:cycle'], ['stick', 'help.stickGaze']
]

const prev = []
let stickActive = false

if (typeof window !== 'undefined') {
  window.addEventListener('gamepadconnected', e => { ui.pad.connected = true; ui.pad.name = e.gamepad.id.replace(/\s*\(.*\)\s*/g, ' ').trim() })
  window.addEventListener('gamepaddisconnected', () => { ui.pad.connected = false; ui.pad.name = '' })
}

/** Вика се на всеки кадър от рендъра. L — позиции на куклите, pointer(x, y, down) — насочва погледа. */
export function pollGamepad (L, k, pointer) {
  if (!ui.pad.connected || !navigator.getGamepads) return
  const gp = [...navigator.getGamepads()].find(Boolean)
  if (!gp) return
  gp.buttons.forEach((b, i) => {
    const down = b.pressed
    if (down && !prev[i] && BUTTONS[i]) act(BUTTONS[i])
    prev[i] = down
  })
  const x = gp.axes[0] || 0, y = gp.axes[1] || 0
  if (Math.hypot(x, y) > 0.25) {
    const pos = L.pos?.[ui.puppet]?.vis ? L.pos[ui.puppet] : L.host
    pointer(pos.x + x * 320 * k, pos.y + y * 320 * k, true)
    stickActive = true
  } else if (stickActive) {
    pointer(L.host.x, L.host.y, false)
    stickActive = false
  }
}

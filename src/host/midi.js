// MIDI контролер (пад, клавиатура). Всяка нота/бутон може да се „научи“ за действие.
// По подразбиране — стандартните ноти на барабанните падове (36–45).
import { P, ui } from './settings.js'
import { act } from './actions.js'

export const DEFAULT_MIDI = {
  'note:36': 'exp:calm', 'note:37': 'exp:smile', 'note:38': 'exp:surp', 'note:39': 'exp:angry',
  'note:40': 'puppet', 'note:41': 'gaze:cycle', 'note:42': 'hb', 'note:43': 'lower', 'note:44': 'take', 'note:45': 'play'
}

let access = null

export const midiMap = () => (Object.keys(P.midiMap).length ? P.midiMap : DEFAULT_MIDI)

function onMessage (e) {
  const [st, d1, d2] = e.data
  const cmd = st & 0xf0
  let key = null
  if (cmd === 0x90 && d2 > 0) key = 'note:' + d1
  else if (cmd === 0xb0 && d2 > 63) key = 'cc:' + d1
  if (!key) return
  if (ui.midi.learn) {
    const map = { ...midiMap() }
    for (const k in map) if (map[k] === ui.midi.learn) delete map[k] // едно действие — един бутон
    map[key] = ui.midi.learn
    P.midiMap = map
    ui.midi.learn = ''
    return
  }
  act(midiMap()[key])
}

function refresh () {
  const inputs = [...access.inputs.values()]
  inputs.forEach(i => { i.onmidimessage = onMessage })
  ui.midi.inputs = inputs.map(i => i.name || 'MIDI')
  ui.midi.state = inputs.length ? 'on' : 'none'
}

export async function connectMidi () {
  if (!navigator.requestMIDIAccess) { ui.midi.state = 'unsupported'; return }
  try {
    access = await navigator.requestMIDIAccess()
    access.onstatechange = refresh
    refresh()
  } catch {
    ui.midi.state = 'denied'
  }
}

export function resetMidi () { P.midiMap = {} }

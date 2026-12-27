// MIDI и геймпад → действия.
import { describe, it, expect, beforeEach, vi } from 'vitest'

const acts = vi.hoisted(() => [])
vi.mock('@/host/actions.js', () => ({ act: a => acts.push(a) }))

const { connectMidi, midiMap, resetMidi, DEFAULT_MIDI } = await import('@/host/midi.js')
const { pollGamepad } = await import('@/host/gamepad.js')
const { ui, P } = await import('@/host/settings.js')

beforeEach(() => { acts.length = 0; resetMidi(); ui.midi.learn = '' })

describe('MIDI', () => {
  async function connect () {
    const input = { name: 'Pad X' }
    navigator.requestMIDIAccess = vi.fn(async () => ({ inputs: new Map([['1', input]]), onstatechange: null }))
    await connectMidi()
    return msg => input.onmidimessage({ data: msg })
  }

  it('свързва се и вижда контролера', async () => {
    await connect()
    expect(ui.midi).toMatchObject({ state: 'on', inputs: ['Pad X'] })
  })

  it('барабанните ноти по подразбиране работят веднага; note-off и тих CC се пропускат', async () => {
    const send = await connect()
    send([0x90, 37, 100])   // нота 37 → усмивка
    send([0x80, 37, 0])     // отпускане
    send([0x90, 42, 0])     // note-on с 0 = отпускане
    send([0xb0, 5, 10])     // CC под 64
    expect(acts).toEqual([DEFAULT_MIDI['note:37']])
  })

  it('„научи“: следващият бутон поема действието, старият го губи', async () => {
    const send = await connect()
    ui.midi.learn = 'hb'
    send([0x90, 60, 90])
    expect(ui.midi.learn).toBe('')
    expect(midiMap()['note:60']).toBe('hb')
    expect(Object.values(P.midiMap).filter(a => a === 'hb')).toHaveLength(1)
    send([0x90, 60, 90])
    expect(acts).toEqual(['hb'])
  })

  it('отказан достъп / няма поддръжка', async () => {
    navigator.requestMIDIAccess = vi.fn(async () => { throw new Error('no') })
    await connectMidi(); expect(ui.midi.state).toBe('denied')
    delete navigator.requestMIDIAccess
    await connectMidi(); expect(ui.midi.state).toBe('unsupported')
  })
})

describe('геймпад', () => {
  const L = { host: { x: 100, y: 100 }, guest: { x: 300, y: 100 }, pos: { host: { x: 100, y: 100, vis: 1 }, guest: { x: 300, y: 100, vis: 1 } } }
  let pad
  beforeEach(() => {
    pad = { buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] }
    navigator.getGamepads = () => [pad]
    ui.pad.connected = true
  })

  it('бутонът действа веднъж на натискане, не докато е задържан', () => {
    pad.buttons[2].pressed = true
    pollGamepad(L, 1, () => {}); pollGamepad(L, 1, () => {})
    pad.buttons[2].pressed = false; pollGamepad(L, 1, () => {})
    pad.buttons[2].pressed = true; pollGamepad(L, 1, () => {})
    expect(acts).toEqual(['exp:smile', 'exp:smile'])
  })

  it('лявата палка насочва погледа на активната кукла, мъртва зона в средата', () => {
    const pointer = vi.fn()
    pad.axes = [0.1, 0.1]; pollGamepad(L, 1, pointer)
    expect(pointer).not.toHaveBeenCalled()
    ui.puppet = 'guest'
    pad.axes = [1, 0]; pollGamepad(L, 1, pointer)
    expect(pointer).toHaveBeenLastCalledWith(620, 100, true)
    pad.axes = [0, 0]; pollGamepad(L, 1, pointer)
    expect(pointer).toHaveBeenLastCalledWith(100, 100, false)
    ui.puppet = 'host'
  })
})

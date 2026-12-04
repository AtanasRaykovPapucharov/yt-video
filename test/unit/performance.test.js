// Пътечката „Кукловод“: дубли, изпълнение, отмяна/повтори.
import { describe, it, expect, beforeEach, vi } from 'vitest'

// управляем „пулт“: ние казваме кога свири и къде е
const clock = vi.hoisted(() => ({ playing: false, pos: 0, handlers: [] }))
vi.mock('@/host/mixer.js', () => ({
  isPlaying: () => clock.playing,
  position: () => clock.pos,
  onPlayState: fn => { clock.handlers.push(fn); return () => {} }
}))

const perf = await import('@/host/performance.js')
const { ui, S } = await import('@/host/settings.js')

function play (at = clock.pos) { clock.pos = at; clock.playing = true; clock.handlers.forEach(f => f(true)) }
function stop () { clock.playing = false; clock.handlers.forEach(f => f(false)) }
const at = (t, fn) => { clock.pos = t; fn() }
const brief = () => perf.getEvents().map(e => `${e.t}:${e.type}${e.who ? '/' + e.who : ''}=${e.v}`)

beforeEach(() => {
  if (ui.take) perf.toggleTake()
  stop()
  clock.pos = 0
  perf.setEvents([])
  Object.assign(ui, { exp: { host: 'calm', guest: 'calm' }, gaze: 'auto', hb: false, lower: true })
  S.lower = true
})

describe('perform без дубъл', () => {
  it('сменя състоянието, но не записва', () => {
    play(1)
    perf.perform('exp', 'smile', 'host')
    expect(ui.exp.host).toBe('smile')
    expect(perf.getEvents()).toEqual([])
  })
})

describe('дубъл', () => {
  it('записва само докато лентата върви, маркерите се появяват при спиране', () => {
    perf.toggleTake()
    perf.perform('exp', 'angry', 'host') // лентата не върви
    play(0)
    at(1.25, () => perf.perform('exp', 'smile', 'host'))
    at(2, () => perf.perform('hb', true))
    expect(perf.getTakeEvents()).toHaveLength(2)
    expect(perf.getEvents()).toHaveLength(0)
    stop()
    expect(brief()).toEqual(['1.25:exp/host=smile', '2:hb=true'])
  })

  it('нов дубъл заменя само пипнатото и само в изсвирения отрязък', () => {
    perf.setEvents([
      { t: 1, type: 'exp', who: 'host', v: 'smile' },
      { t: 2, type: 'exp', who: 'guest', v: 'surp' },
      { t: 3, type: 'hb', v: true },
      { t: 9, type: 'exp', who: 'host', v: 'angry' } // след отрязъка — остава
    ])
    perf.toggleTake()
    play(0)
    at(1.5, () => perf.perform('exp', 'surp', 'host'))
    clock.pos = 5
    stop()
    expect(brief()).toEqual(['1.5:exp/host=surp', '2:exp/guest=surp', '3:hb=true', '9:exp/host=angry'])
  })

  it('дубъл без действия не променя нищо', () => {
    perf.setEvents([{ t: 1, type: 'gaze', v: 'camera' }])
    perf.toggleTake(); play(0); clock.pos = 4; stop()
    expect(brief()).toEqual(['1:gaze=camera'])
  })
})

describe('изпълнение', () => {
  it('stateAt дава състоянието в момента', () => {
    perf.setEvents([
      { t: 1, type: 'exp', who: 'host', v: 'smile' },
      { t: 2, type: 'lower', v: false },
      { t: 3, type: 'exp', who: 'host', v: 'angry' }
    ])
    expect(perf.stateAt(0).exp.host).toBe('calm')
    expect(perf.stateAt(2.5)).toMatchObject({ exp: { host: 'smile' }, lower: false })
    expect(perf.stateAt(10).exp.host).toBe('angry')
  })

  it('tickPerformance изпълнява подминатите маркери, а между тях може импровизация', () => {
    perf.setEvents([{ t: 1, type: 'exp', who: 'host', v: 'smile' }, { t: 3, type: 'hb', v: true }])
    play(0)
    at(0.5, () => perf.tickPerformance())
    perf.perform('exp', 'angry', 'host') // импровизация
    at(0.9, () => perf.tickPerformance())
    expect(ui.exp.host).toBe('angry')
    at(1.1, () => perf.tickPerformance())
    expect(ui.exp.host).toBe('smile')
    at(3.2, () => perf.tickPerformance())
    expect(ui.hb).toBe(true)
  })

  it('скок назад връща състоянието от пътечката', () => {
    perf.setEvents([{ t: 1, type: 'exp', who: 'host', v: 'smile' }])
    play(2); perf.tickPerformance()
    at(0.2, () => perf.tickPerformance())
    expect(ui.exp.host).toBe('calm')
  })
})

describe('отмени / повтори', () => {
  it('изтриване, преместване, дубъл и „изтрий всички“ се отменят', () => {
    perf.setEvents([{ t: 1, type: 'hb', v: true }, { t: 2, type: 'hb', v: false }])
    expect(ui.canUndo).toBe(false)
    const [a] = perf.getEvents()
    perf.removeEvent(a.id)
    expect(brief()).toEqual(['2:hb=false'])
    expect(perf.undo()).toBe(true)
    expect(brief()).toEqual(['1:hb=true', '2:hb=false'])
    expect(perf.redo()).toBe(true)
    expect(brief()).toEqual(['2:hb=false'])

    perf.beginMove(); perf.moveEvent(perf.getEvents()[0].id, 0.5)
    expect(brief()).toEqual(['0.5:hb=false'])
    perf.undo()
    expect(brief()).toEqual(['2:hb=false'])

    perf.clearEvents()
    expect(perf.getEvents()).toEqual([])
    perf.undo()
    expect(brief()).toEqual(['2:hb=false'])
  })

  it('нова промяна изчиства „повтори“; нов епизод — цялата история', () => {
    perf.setEvents([{ t: 1, type: 'hb', v: true }])
    perf.removeEvent(perf.getEvents()[0].id)
    perf.undo()
    expect(ui.canRedo).toBe(true)
    perf.removeEvent(perf.getEvents()[0].id)
    expect(ui.canRedo).toBe(false)
    perf.clearEvents(true)
    expect(ui.canUndo).toBe(false)
  })

  it('по време на дубъл отмяната е заключена', () => {
    perf.setEvents([{ t: 1, type: 'hb', v: true }])
    perf.removeEvent(perf.getEvents()[0].id)
    perf.toggleTake(); play(0)
    expect(perf.undo()).toBe(false)
  })
})

describe('запазване', () => {
  it('setEvents пази само валидни маркери и ги подрежда; exportEvents маха id', () => {
    perf.setEvents([{ t: 2, type: 'hb', v: true }, { t: 'x', type: 'hb' }, { t: 1, type: 'evil', v: 1 }, null, { t: 0.5, type: 'exp', who: 'guest', v: 'smile' }])
    expect(perf.exportEvents()).toEqual([{ t: 0.5, type: 'exp', who: 'guest', v: 'smile' }, { t: 2, type: 'hb', v: true }])
  })
})

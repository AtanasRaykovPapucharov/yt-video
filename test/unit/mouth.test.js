// Устата: контурът е на самата уста (не на езика) и отварянето е без скок.
import { describe, it, expect } from 'vitest'
import { _draw } from '@/host/character.js'

/** Подменен canvas: записва всяко рисуване. */
function fakeCtx () {
  const ops = []
  const rec = name => (...a) => ops.push([name, ...a])
  const ctx = { ops, lineWidth: 1, strokeStyle: '#000', fillStyle: '#000' }
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'ellipse', 'arc', 'rect', 'closePath', 'fill', 'stroke', 'clip', 'save', 'restore', 'fillRect']) ctx[n] = rec(n)
  return ctx
}
/** Пътят, който е бил текущ при всяко stroke(): операциите от последния beginPath до stroke. */
function strokedPaths (ops) {
  const out = []
  ops.forEach((op, i) => {
    if (op[0] !== 'stroke') return
    let j = i
    while (j > 0 && ops[j][0] !== 'beginPath') j--
    out.push(ops.slice(j, i).map(o => o[0]))
  })
  return out
}

describe('уста', () => {
  it('регресия: контурът на отворената уста е самата уста, а не кръг около езика', () => {
    for (const round of [0, 1]) {
      const ctx = fakeCtx()
      _draw.mouth(ctx, 24, 40, 0.2, 66, '', round)
      const paths = strokedPaths(ctx.ops)
      expect(paths).toHaveLength(1)
      expect(paths[0]).not.toContain('ellipse')
      expect(paths[0].filter(x => x === 'quadraticCurveTo')).toHaveLength(2)
    }
  })

  it('с цветни устни — същото (иначе дебел кръг около езика)', () => {
    const ctx = fakeCtx()
    _draw.mouth(ctx, 30, 40, 1, 66, '#0c0b0b')
    expect(strokedPaths(ctx.ops)[0]).not.toContain('ellipse')
  })

  it('затворената черта и току-що отворената уста съвпадат (без скок)', () => {
    const closed = fakeCtx(), open = fakeCtx()
    _draw.mouth(closed, 1.1, 40, 1, 66, '')
    _draw.mouth(open, 1.3, 40, 1, 66, '')
    const ctrl = ops => ops.filter(o => o[0] === 'quadraticCurveTo').map(o => o[2])
    const c = ctrl(closed.ops)[0]
    for (const y of ctrl(open.ops)) expect(Math.abs(y - c)).toBeLessThan(2.5)
  })

  it('без черта: устата на котарака не рисува нищо, докато е затворена', () => {
    const ctx = fakeCtx()
    _draw.mouth(ctx, 0.5, 30, 0, 52, '', 0, false)
    expect(ctx.ops).toEqual([])
  })
})

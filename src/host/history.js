// Обща история за „Отмени“ / „Повтори“: пътечката „Кукловод“ и клиповете.
// Всяка част се регистрира с get() → копие на състоянието и set(копие).
import { ui } from './settings.js'

const parts = []
const past = []
const future = []
let locked = () => false
const MAX = 80

export function historyPart (get, set) { parts.push({ get, set }) }
/** Докато fn() е вярно (напр. тече дубъл), отмяната не работи. */
export function historyLock (fn) { locked = fn }

const snap = () => parts.map(p => p.get())
const apply = s => parts.forEach((p, i) => p.set(s[i]))
function flags () { ui.canUndo = past.length > 0; ui.canRedo = future.length > 0 }

/** Запомня състоянието преди промяна. */
export function checkpoint () {
  past.push(snap())
  if (past.length > MAX) past.shift()
  future.length = 0
  flags()
}

export function undo () {
  if (!past.length || locked()) return false
  future.push(snap())
  apply(past.pop())
  flags()
  return true
}

export function redo () {
  if (!future.length || locked()) return false
  past.push(snap())
  apply(future.pop())
  flags()
  return true
}

/** Нов/отворен епизод — нова история. */
export function resetHistory () { past.length = 0; future.length = 0; flags() }

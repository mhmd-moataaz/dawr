/**
 * Unit tests for the scheduling math (no database needed).
 * Run: npx tsx tests/engine.test.mjs
 */
import { scoreTicket, rankTickets } from '../src/lib/scoring.ts'

let failed = 0
function check(name, cond, extra) {
  if (cond) console.log('  PASS  ' + name)
  else {
    console.log('  FAIL  ' + name, extra ?? '')
    failed++
  }
}

const now = Date.UTC(2026, 11, 20, 12, 0, 0)
const t = (minutesAgo, priority, number, aging = 300) => ({
  priority,
  number,
  aging_seconds: aging,
  created_at: new Date(now - minutesAgo * 60000)
})

console.log('scoring')
check('normal ticket has no boost', scoreTicket(t(0, 0, 1), now).score === 0)
check('special case gets +20', scoreTicket(t(0, 20, 1), now).score === 20)
check('one aging window gives +10', scoreTicket(t(5, 0, 1), now).aging === 10)
check('aging is capped at +60', scoreTicket(t(600, 0, 1), now).aging === 60)

console.log('ranking')
const urgent = t(0, 40, 1)
const normal = t(5, 0, 2)
const special = t(1, 20, 3)
const ranked = rankTickets([normal, urgent, special], now).map((x) => x.number)
check('urgent first, special second, normal third', ranked.join(',') === '1,3,2', ranked)

const halfHourNormal = t(30, 0, 8)
check('30 minutes of waiting is worth +60 (capped)', scoreTicket(halfHourNormal, now).score === 60)

const veryOldNormal = t(200, 0, 4)
const freshSpecial = t(0, 20, 5)
const ranked2 = rankTickets([freshSpecial, veryOldNormal], now).map((x) => x.number)
check('aging lets a long waiter overtake a fresh special case', ranked2[0] === 4, ranked2)

const a = t(10, 0, 6)
const b = t(10, 0, 7)
const ranked3 = rankTickets([b, a], now).map((x) => x.number)
check('tie breaks by arrival order', ranked3.join(',') === '6,7', ranked3)

console.log(failed ? 'UNIT TESTS FAILED (' + failed + ')' : 'UNIT TESTS PASSED')
process.exit(failed ? 1 : 0)

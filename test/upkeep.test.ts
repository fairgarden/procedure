import { describe, expect, it } from 'vitest'
import { checklistOf, oursIn, untouched } from '../lib/handbook/checklist.ts'
import { emptyHandbook } from '../lib/handbook/model.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { inOrder } from '../lib/handbook/placement.ts'
import { suggestOurs } from '../lib/handbook/suggest.ts'
import { dueIn, monthsAfter, monthsBetweenReviews } from '../lib/handbook/upkeep.ts'
import { answering } from './helpers/answering.ts'

/** Which policies nobody has looked at for as long as the group says. */

const add = (handbook: ReturnType<typeof emptyHandbook>, id: string, given = {}) => {
  const starter = STARTERS.find((each) => each.id === id)!
  buildStarter(handbook, starter, answering(starter.questions!, given))
}
const day = (text: string) => new Date(`${text}T12:00:00Z`)

describe('looking policies over', () => {
  it('counts months to the same day, or the last there is', () => {
    expect(monthsAfter(day('2026-01-31'), 1)).toEqual(day('2026-02-28'))
    expect(monthsAfter(day('2026-03-15'), 12)).toEqual(day('2027-03-15'))
  })

  it('goes by a year, or by what the group’s own policy says', () => {
    const handbook = emptyHandbook('Test')
    expect(monthsBetweenReviews(handbook)).toBe(12)
    add(handbook, 'looking-over-our-policies', { often: '2' })
    expect(monthsBetweenReviews(handbook)).toBe(24)
    add(handbook, 'looking-over-our-policies', { often: '6', 'often-unit': 'months' })
    expect(monthsBetweenReviews(handbook)).toBe(6)
  })

  it('has what was longest ago first, and nothing that was looked at since', () => {
    const handbook = emptyHandbook('Test')
    add(handbook, 'who-gets-help')
    add(handbook, 'signing-a-contract')
    const since: Record<string, Date> = { 'policies/getting-help.json': day('2025-06-01'), 'procedures/somebody-asks-for-help.json': day('2026-11-01'), 'policies/who-signs-a-contract.json': day('2025-01-01') }
    expect(dueIn(handbook, (path) => since[path], day('2026-12-21')).map(({ id }) => id)).toEqual(['who-signs-a-contract', 'getting-help'])
    expect(dueIn(handbook, () => undefined, day('2026-12-21'))).toEqual([])
  })
})

describe('coming back to change one', () => {
  it('knows an item a draft has not touched from one it has, down to a number its steps go by', () => {
    const before = emptyHandbook('Test')
    add(before, 'spending-money')
    const item = checklistOf(before).find(({ id }) => id === 'spending')!
    const after = structuredClone(before)
    expect(untouched(after, before, item)).toBe(true)
    // Not a word of the procedure changes, only what the rule beside its step says.
    const rule = after.policies['who-approves-spending']
    after.policies[rule.id] = { ...rule, purpose: 'Something else.' }
    expect(untouched(after, before, item)).toBe(false)
    // Nor is one that was never written.
    expect(untouched(emptyHandbook(), emptyHandbook(), item)).toBe(false)
  })

  it('finds what a group has by what somebody would type, and offers each place to change it once', () => {
    const handbook = emptyHandbook('Test')
    for (const id of ['spending-money', 'hiring']) add(handbook, id)
    const ours = oursIn(handbook)
    const [first, ...rest] = suggestOurs('Raise the spending limit', ours)
    expect(first).toMatchObject({ to: 'checklist/spending' })
    // The item, its procedure and its rule are all changed there.
    expect(rest.map(({ to }) => to)).not.toContain('checklist/spending')
    expect(suggestOurs('', ours)).toEqual([])
    expect(suggestOurs('Change our policy', ours)).toEqual([])
    expect(suggestOurs('Beekeeping', ours)).toEqual([])
    // What nobody has written is only among what could be added.
    expect(ours.some(({ start }) => start === 'item:conflicts-of-interest')).toBe(false)
  })

  it('lists things in the order the documents have them, whatever order they come back in', () => {
    const handbook = emptyHandbook('Test')
    for (const id of ['what-comes-round', 'spending-money']) add(handbook, id)
    const written = handbook.pnp.chapters.flatMap(({ procedures }) => procedures)
    // As the database has them: the shortest key first.
    const byLength = Object.fromEntries(Object.entries(handbook.procedures).sort(([a], [b]) => a.length - b.length))
    expect(Object.keys(byLength)).not.toEqual(written)
    expect(inOrder({ ...handbook, procedures: byLength }, 'procedures').map(({ id }) => id)).toEqual(written)
    // And one that is nowhere yet comes after.
    byLength.adrift = { id: 'adrift', title: 'Adrift', steps: [] }
    expect(inOrder({ ...handbook, procedures: byLength }, 'procedures').at(-1)!.id).toBe('adrift')
  })
})

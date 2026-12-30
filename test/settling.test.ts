import { describe, expect, it } from 'vitest'
import { settlingOf } from '@fairgarden/procedure/app/[tenant]/[locale]/[prefs]/[flags]/drafts/[draft]/settling'
import { settledIn, settleField } from '@fairgarden/procedure/lib/forms/settle'
import { mergeHandbooks, type Side } from '@fairgarden/procedure/lib/handbook/merge'
import { emptyHandbook, type Handbook } from '@fairgarden/procedure/lib/handbook/model'
import { withSetting } from '@fairgarden/procedure/lib/handbook/settings'
import { buildStarter, STARTERS } from '@fairgarden/procedure/lib/handbook/starters'
import { tryOut } from '@fairgarden/procedure/lib/handbook/trial'
import { check } from '@fairgarden/procedure/lib/handbook/checks'
import { answering } from './helpers/answering'

/** What a draft and what is in force both changed, as somebody chooses between the two: a rule as a whole, and never from its parts. */

const garden = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  const spending = STARTERS.find(({ id }) => id === 'spending-money')!
  buildStarter(handbook, spending, answering(spending.questions!))
  handbook.policies['quiet-hours'] = { id: 'quiet-hours', title: 'Quiet hours', topic: 'spaces', kind: 'statement', text: 'It is quiet for {hours} each night.', terms: [{ id: 'hours', type: 'number', label: 'For how long', value: 8, unit: 'hours' }] }
  return handbook
}
/** With an amount set, as a motion or an answer sets it: its examples go with it. */
const spending = async (planned: number, handbook = garden()): Promise<Handbook> => {
  const changed = await withSetting(handbook, 'who-approves-spending/planned', planned, async (policy, { organization }) => {
    const { evaluator } = await tryOut(policy, organization)
    return (facts) => evaluator.evaluate(policy.id, facts)
  })
  if (typeof changed === 'string') throw new Error(changed)
  return changed.handbook
}
const quiet = (value: number): Handbook => {
  const handbook = garden()
  Object.assign(handbook.policies['quiet-hours'], { terms: [{ id: 'hours', type: 'number', label: 'For how long', value, unit: 'hours' }] })
  return handbook
}
/** The choices of a draft, on a page. */
const choices = (mine: Handbook, theirs: Handbook) => {
  const { handbook, conflicts } = mergeHandbooks(garden(), mine, theirs)
  const instead = mergeHandbooks(garden(), mine, theirs, Object.fromEntries(conflicts.map(({ at }) => [at, 'theirs' as const]))).handbook
  return { conflicts, settling: settlingOf(conflicts, handbook, instead) }
}
const said = (lines: { text: string }[] | null) => lines?.map(({ text }) => text).join('\n')

describe('what both changed', () => {
  it('is one choice for a rule, whole on either side, with what differs in it marked', async () => {
    const { conflicts, settling } = choices(await spending(950), await spending(1200))
    // The amount, and the examples that go up to it and past it.
    expect(conflicts.length).toBeGreaterThan(1)
    expect(settling).toHaveLength(1)
    const [{ at, title, mine, theirs }] = settling
    expect(title).toBe('Who approves spending')
    expect(at).toEqual(conflicts.map((conflict) => conflict.at))
    expect(said(mine)).toContain('(a) the treasurer, if all of these are true:')
    expect(mine!.filter(({ differs }) => differs).map(({ text }) => text.trim())).toEqual(['(i) the cost of the expense is at most $950;'])
    expect(theirs!.filter(({ differs }) => differs).map(({ text }) => text.trim())).toEqual(['(i) the cost of the expense is at most $1,200;'])
  })

  it('is taken whole from the side that somebody chose, and its examples still hold', async () => {
    const [mine, theirs] = [await spending(950), await spending(1200)]
    const { settling } = choices(mine, theirs)
    for (const [side, chosen] of [['mine', mine], ['theirs', theirs]] as [Side, Handbook][]) {
      const form = new FormData()
      form.set(settleField(settling[0].at), side)
      form.set('intent', 'catch-up')
      const { handbook, conflicts } = mergeHandbooks(garden(), mine, theirs, settledIn(form))
      expect(conflicts).toEqual([])
      expect(handbook.policies['who-approves-spending']).toEqual(chosen.policies['who-approves-spending'])
      expect((await check(handbook)).report.examples.every(({ passed }) => passed)).toBe(true)
    }
    // Nothing is chosen for anybody.
    const none = new FormData()
    none.set(settleField(settling[0].at), 'neither')
    expect(settledIn(none)).toEqual({})
  })

  it('is said in the sentence a value is in, and not as a number by itself', () => {
    const [{ title, mine, theirs }] = choices(quiet(9), quiet(10)).settling
    expect(title).toBe('Quiet hours')
    expect([said(mine), said(theirs)]).toEqual(['It is quiet for 9 hours each night.', 'It is quiet for 10 hours each night.'])
    // All of it is what differs, so none of it is marked.
    expect(mine![0].differs).toBe(false)
  })

  it('is a choice of its own for what a policy says about itself, and for anything else', () => {
    const change = (purpose: string, name: string, value: number) => {
      const handbook = quiet(value)
      handbook.policies['quiet-hours'].purpose = purpose
      handbook.organization.name = name
      return handbook
    }
    const { settling } = choices(change('So that people sleep.', 'Maple Garden', 9), change('For the neighbors.', 'Maple Street', 10))
    expect(settling.map(({ title, mine, theirs }) => [title, said(mine), said(theirs)])).toEqual([
      ['name', 'Maple Garden', 'Maple Street'],
      ['Quiet hours', 'It is quiet for 9 hours each night.', 'It is quiet for 10 hours each night.'],
      ['Quiet hours · purpose', 'So that people sleep.', 'For the neighbors.'],
    ])
  })

  it('is what was taken out on the one side, whole', () => {
    const gone = garden()
    delete gone.policies['quiet-hours']
    expect(choices(gone, quiet(10)).settling).toEqual([{ at: ['policies/quiet-hours.json'], title: 'Quiet hours', mine: null, theirs: [{ text: 'Quiet hours', differs: false }] }])
  })
})

import { describe, expect, it } from 'vitest'
import { answeredTogether, mergeAnswered } from '../lib/handbook/answered-together.ts'
import { mergeHandbooks, type Side } from '../lib/handbook/merge.ts'
import { emptyHandbook, type ChoicePolicy, type Handbook, type PermissionPolicy } from '../lib/handbook/model.ts'
import { settingsIn, withSetting, type SettingValue } from '../lib/handbook/settings.ts'
import { buildStarter, STARTERS } from '../lib/handbook/starters.ts'
import { tryOut } from '../lib/handbook/trial.ts'
import { updatesIn } from '../lib/handbook/updates.ts'
import { isAsWritten } from '../lib/handbook/written.ts'
import { answering } from './helpers/answering.ts'

/** One policy, written from questions, that two drafts have answered apart. */

const POLICY = 'who-approves-spending'
const garden = (): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  const spending = STARTERS.find(({ id }) => id === 'spending-money')!
  buildStarter(handbook, spending, answering(spending.questions!))
  return handbook
}
const having = async (values: Record<string, SettingValue>, { of = POLICY, from = garden() }: { of?: string; from?: Handbook } = {}): Promise<Handbook> => {
  let handbook = from
  for (const [question, value] of Object.entries(values)) {
    const changed = await withSetting(handbook, `${of}/${question}`, value, async (policy, { organization }) => {
      const { evaluator } = await tryOut(policy, organization)
      return (facts) => evaluator.evaluate(policy.id, facts)
    })
    if (typeof changed === 'string') throw new Error(`${question}: ${changed}`)
    handbook = changed.handbook
  }
  return handbook
}
/** Documents with one of the ready-made texts in them. */
const started = (name: string): Handbook => {
  const handbook = emptyHandbook('Maple Street Garden')
  const starter = STARTERS.find(({ id }) => id === name)!
  buildStarter(handbook, starter, answering(starter.questions!))
  return handbook
}
const values = (handbook: Handbook) => Object.fromEntries(settingsIn(handbook).flatMap(({ id, value }) => (id.startsWith(`${POLICY}/`) ? [[id.slice(POLICY.length + 1), value]] : [])))
const together = (mine: Handbook, theirs: Handbook, side?: Side) => {
  const base = garden()
  const { conflicts } = mergeHandbooks(base, mine, theirs)
  const { handbook } = mergeHandbooks(base, mine, theirs, side && Object.fromEntries(conflicts.map(({ at }) => [at, side])))
  return { conflicts, plain: handbook, handbook: answeredTogether(handbook, { base, mine, theirs }) }
}

describe('a policy written from questions, that two drafts answered apart', () => {
  it('is written from both, once they are together', async () => {
    const { conflicts, plain, handbook } = together(await having({ planned: 1500 }), await having({ small: 300 }))
    expect(conflicts).toEqual([])
    expect(isAsWritten(plain, 'policies', POLICY, 'starter:spending-money')).toBe(false)
    expect(isAsWritten(handbook, 'policies', POLICY, 'starter:spending-money')).toBe(true)
    expect(values(handbook)).toMatchObject({ small: 300, planned: 1500 })
    expect(handbook).toEqual({ ...plain, written: handbook.written })
    expect(updatesIn(handbook)).toEqual([])
    // As one after the other would have written it.
    expect(handbook).toEqual(await having({ small: 300, planned: 1500 }))
  })

  it('goes by the answers of the side whose rule somebody chose', async () => {
    const [mine, theirs] = [await having({ planned: 1500 }), await having({ planned: 2000 })]
    const chosen = together(mine, theirs, 'theirs')
    expect(chosen.conflicts).not.toEqual([])
    // The rule is theirs, and what it was answered from was not: its questions wrote something else.
    expect(Object.keys(values(chosen.plain))).not.toContain('planned')
    expect(chosen.handbook).toEqual(theirs)
    expect(together(mine, theirs, 'mine').handbook).toEqual(mine)
  })

  it('goes by the rule that was chosen as a whole, and by no answer of the other side’s', async () => {
    const [mine, theirs] = [await having({ planned: 1500, small: 300 }), await having({ planned: 2000 })]
    expect(together(mine, theirs, 'theirs').handbook).toEqual(theirs)
    expect(together(mine, theirs, 'mine').handbook).toEqual(mine)
  })

  it('says that it was changed since, where no answers write it', async () => {
    const [mine, theirs] = [await having({ planned: 1500 }), await having({ small: 300 })]
    theirs.policies[POLICY].notes = 'Ask before you buy, and not after.'
    const { plain, handbook } = together(mine, theirs)
    expect(handbook).toEqual(plain)
    expect(handbook.written?.[`policies/${POLICY}.json`]).toEqual(mine.written?.[`policies/${POLICY}.json`])
    // Nothing of it has been improved, so there is nothing to look at again.
    expect(updatesIn(handbook)).toEqual([])
  })

  it('has what only one of them answered, where both went against each other in another answer', async () => {
    const [mine, theirs] = [await having({ small: 400 }), await having({ small: 300, planned: 1500 })]
    const sides = (theirs: Handbook) => {
      const { conflicts, handbook } = mergeAnswered(garden(), mine, theirs)
      const by = (side: Side) => mergeAnswered(garden(), mine, theirs, Object.fromEntries(conflicts.map(({ at }) => [at, side])))
      return { conflicts, handbook, mine: by('mine'), theirs: by('theirs') }
    }
    const both = sides(theirs)
    expect(both.conflicts).not.toEqual([])
    // Nobody went back on what the committee can approve, whichever of the two the treasurer has.
    expect(both.mine).toEqual({ conflicts: [], handbook: await having({ planned: 1500, small: 400 }) })
    expect(both.theirs).toEqual({ conflicts: [], handbook: theirs })
    // Until somebody has chosen, it is as the draft has it.
    expect(both.handbook).toEqual(both.mine.handbook)
    // By the rule alone, though somebody has given the policy another title.
    theirs.policies[POLICY].title = 'Who approves what we spend'
    const named = sides(theirs)
    expect(named.mine.handbook.policies[POLICY]).toEqual({ ...both.mine.handbook.policies[POLICY], title: 'Who approves what we spend' })
    // Where somebody has rewritten the rule itself, it is one side's as a whole.
    const { cases } = theirs.policies[POLICY] as ChoicePolicy
    cases[1].condition.tests = cases[1].condition.tests.toReversed()
    expect((sides(theirs).mine.handbook.policies[POLICY] as ChoicePolicy).cases).toEqual((mine.policies[POLICY] as ChoicePolicy).cases)
  })

  it('has both of any two answers, as one after the other, and nobody has to choose', async () => {
    // Two of these add a case each, two change the same condition, and all of them change the examples.
    const all: [string, SettingValue][] = [['small', 300], ['planned', 1500], ['unplanned', 'executive'], ['routine', 'yes'], ['emergency', 'yes']]
    for (const [question, value] of all) {
      for (const [other, more] of all) {
        if (question === other) continue
        const { conflicts, handbook } = mergeAnswered(garden(), await having({ [question]: value }), await having({ [other]: more }))
        expect([question, other, conflicts]).toEqual([question, other, []])
        expect(handbook).toEqual(await having({ [question]: value, [other]: more }))
      }
    }
  })

  it('has what only one of them answered, also where somebody has put it in other words and turned a number since', async () => {
    const answered = await having({ planned: 1000 })
    answered.policies[POLICY].title = 'Who approves what we spend'
    const theirs = await having({ 'small-and-planned/condition/0': 400 }, { from: answered })
    const mine = await having({ small: 300 })
    const { conflicts } = mergeAnswered(garden(), mine, theirs)
    expect(conflicts.map(({ at }) => at)).toContain(`policies/${POLICY}.json/cases/small-and-planned/condition`)
    const numbers = (side: Side) => {
      const { handbook } = mergeAnswered(garden(), mine, theirs, Object.fromEntries(conflicts.map(({ at }) => [at, side])))
      const { title, cases, examples } = handbook.policies[POLICY] as ChoicePolicy
      expect(title).toBe('Who approves what we spend')
      expect(examples.every(({ expect: said, facts }) => said && Object.keys(facts).length === 2)).toBe(true)
      return cases.map(({ condition }) => condition.tests.flatMap((test) => ('compare' in test && 'number' in test.to ? [test.to.number] : [])))
    }
    expect([numbers('mine'), numbers('theirs')]).toEqual([[[300], [1000]], [[400], [1000]]])
  })

  it('is left as it is, where only one of them answered', async () => {
    const [mine, theirs] = [await having({ planned: 1500 }), garden()]
    theirs.policies[POLICY].title = 'Who approves what we spend'
    const { plain, handbook } = together(mine, theirs)
    expect(handbook).toBe(plain)
  })

  it('has what it says about itself from the answers of both, where nobody has put it otherwise', async () => {
    const from = started('notices')
    const change = (values: Record<string, SettingValue>) => having(values, { of: 'who-may-post', from })
    // Its note explains what an administrator is, and by both answers there is none in it any more.
    const [mine, theirs, both] = [await change({ big: 'any-member' }), await change({ official: 'any-member' }), await change({ big: 'any-member', official: 'any-member' })]
    expect(mine.policies['who-may-post'].notes).toBeDefined()
    expect(both.policies['who-may-post'].notes).toBeUndefined()
    expect(mergeAnswered(from, mine, theirs)).toEqual({ conflicts: [], handbook: both })
    mine.policies['who-may-post'].notes = 'Ask in the shed.'
    expect(mergeAnswered(from, mine, theirs).handbook.policies['who-may-post'].notes).toBe('Ask in the shed.')
  })

  it('has the lines of a list that each of them changed', async () => {
    const from = started('budget')
    const [first, second] = settingsIn(from).filter(({ policy, line }) => policy === 'the-budget' && line)
    const change = (...ids: string[]) => having(Object.fromEntries(ids.map((id) => [id.slice('the-budget/'.length), 77])), { of: 'the-budget', from })
    expect(mergeAnswered(from, await change(first.id), await change(second.id))).toEqual({ conflicts: [], handbook: await change(first.id, second.id) })
  })
})

describe('a rule that goes by no questions', () => {
  const RULE = 'finishing-a-trial'
  const [months, hours] = ['long-enough/condition/0', 'hours/condition/0']

  it('has each number that only one of them changed, and its examples as they come out by both', async () => {
    const from = started('joining-on-trial')
    const change = (values: Record<string, SettingValue>) => having(values, { of: RULE, from })
    const was = settingsIn(from).filter(({ policy }) => policy === RULE)
    expect(was.map(({ id }) => id)).toEqual([`${RULE}/${months}`, `${RULE}/${hours}`])
    const [mine, theirs] = [await change({ [months]: 9 }), await change({ [hours]: 99 })]
    // By their parts alone, they go against each other in the examples, and the rule would be one side's.
    expect(mergeHandbooks(from, mine, theirs).conflicts).not.toEqual([])
    const both = await change({ [months]: 9, [hours]: 99 })
    expect(mergeAnswered(from, mine, theirs)).toMatchObject({ conflicts: [], handbook: { policies: both.policies } })
    expect(mergeAnswered(from, theirs, mine)).toMatchObject({ conflicts: [], handbook: { policies: { [RULE]: { requirements: (both.policies[RULE] as PermissionPolicy).requirements } } } })
    // The compiled rule says the same of each example.
    const { examples } = await tryOut(mergeAnswered(from, theirs, mine).handbook.policies[RULE] as PermissionPolicy, from.organization)
    expect(examples.filter(({ passed }) => !passed)).toEqual([])
  })

  it('has somebody choose where both changed one number, and only that is chosen', async () => {
    const from = started('joining-on-trial')
    const change = (values: Record<string, SettingValue>) => having(values, { of: RULE, from })
    const [mine, theirs] = [await change({ [months]: 9 }), await change({ [months]: 8, [hours]: 99 })]
    const { conflicts } = mergeAnswered(from, mine, theirs)
    expect(conflicts).not.toEqual([])
    const by = (side: Side) => settingsIn(mergeAnswered(from, mine, theirs, Object.fromEntries(conflicts.map(({ at }) => [at, side]))).handbook).flatMap(({ policy, value }) => (policy === RULE ? [value] : []))
    expect([by('mine'), by('theirs')]).toEqual([[9, 99], [8, 99]])
  })

  it('is one side’s as a whole, where somebody changed more in it than a number', async () => {
    const from = started('joining-on-trial')
    const [mine, theirs] = [await having({ [months]: 9 }, { of: RULE, from }), await having({ [hours]: 99 }, { of: RULE, from })]
    const rule = theirs.policies[RULE] as PermissionPolicy
    rule.requirements[0].reason = 'Come back in the spring.'
    const { conflicts, handbook } = mergeAnswered(from, mine, theirs)
    expect(conflicts).not.toEqual([])
    expect((handbook.policies[RULE] as PermissionPolicy).requirements).toEqual((mine.policies[RULE] as PermissionPolicy).requirements)
  })
})
